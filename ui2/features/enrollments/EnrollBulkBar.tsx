"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui2/components/Button";
import { ConfirmDialog } from "@/ui2/components/ConfirmDialog";
import { useUpdateEnrollment } from "@/ui2/queries/enrollments";
import type { EnrollmentRecord } from "@/ui2/queries/types";
import { actionPatch, appliesTo, enrollmentState, todayLocal, type BulkAction } from "./enrollLogic";

export const ENROLL_BULK_MAX = 50;
const LABEL: Record<BulkAction, string> = { pause: "Pause", resume: "Resume", end: "End" };

/** TKT-0519: Pause, Resume or End for the ticked enrollments. One request after the other, never in parallel; stops at the first error. */
export function EnrollBulkBar({ selected, onClear }: { selected: readonly EnrollmentRecord[]; onClear: () => void }) {
  const update = useUpdateEnrollment();
  const [pending, setPending] = useState<BulkAction | null>(null);
  const today = todayLocal();
  const targets = (a: BulkAction) => selected.filter((e) => appliesTo(a, enrollmentState(e, today)));
  const tooMany = selected.length > ENROLL_BULK_MAX;

  async function run(a: BulkAction) {
    const list = targets(a);
    let done = 0;
    for (const e of list) {
      try {
        await update.mutateAsync({ enrolmentId: e.EnrolmentID, patch: actionPatch(a, today) });
        done++;
      } catch (err) {
        const msg = `${LABEL[a]}: ${done} of ${list.length} done, stopped at ${e.EnrolmentID}. ${err instanceof Error ? err.message : "Failed."}`;
        toast.error(msg);
        throw new Error(msg);
      }
    }
    toast.success(`${LABEL[a]}: ${done} of ${list.length} done.`);
    onClear();
  }

  const n = pending ? targets(pending).length : 0;
  return (
    <div className="u2-bulk" role="region" aria-label="Actions for selected enrollments">
      <strong>{selected.length} selected</strong>
      {(["pause", "resume", "end"] as const).map((a) => (
        <Button key={a} size="sm" variant={a === "end" ? "danger" : "ghost"} onDark={a !== "end"} disabled={tooMany || targets(a).length === 0} disabledReason={tooMany ? `Select ${ENROLL_BULK_MAX} or fewer.` : `No selected enrollment can be ${a === "end" ? "ended" : a === "pause" ? "paused" : "resumed"}.`} onClick={() => setPending(a)}>
          {LABEL[a]}
        </Button>
      ))}
      <Button size="sm" variant="ghost" onDark onClick={onClear}>Clear selection</Button>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending ? `${LABEL[pending]} ${n} enrollment${n === 1 ? "" : "s"}?` : ""}
        description={pending === "end" ? `${n} enrollments get today as their end date.` : pending === "pause" ? `${n} enrollments are hidden from the schedule until resumed.` : `${n} enrollments return to the schedule.`}
        confirmLabel={pending ? `${LABEL[pending]} ${n} enrollments` : ""}
        danger={pending === "end"}
        onConfirm={async () => { if (pending) await run(pending); }}
      />
    </div>
  );
}
