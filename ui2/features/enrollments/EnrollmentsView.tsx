"use client";

import { useToolsSlot } from "@/ui2/components/ToolsSlot";
import { useDeferredValue, useMemo, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { toast } from "sonner";
import { rateById } from "@/lib/billing";
import { roleGroupOf } from "@/lib/client";
import { formatDate } from "@/lib/formatDate";
import { Button } from "@/ui2/components/Button";
import { ConfirmDialog } from "@/ui2/components/ConfirmDialog";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { useDeleteEnrollment, useEnrollments, useUpdateEnrollment } from "@/ui2/queries/enrollments";
import { useServices } from "@/ui2/queries/services";
import type { EnrollmentRecord, ServiceRecord, UserRecord } from "@/ui2/queries/types";
import { useUsers } from "@/ui2/queries/users";
import "@/ui2/features/accounts/accounts.css";
import { ALL_GROUPS } from "@/ui2/features/services/serviceForm";
import { actionPatch, batchesFor, enrollmentState, startAgainInitial, todayLocal } from "./enrollLogic";
import { EnrollBulkBar } from "./EnrollBulkBar";
import "./enrollments.css";
import { EnrollmentEditSheet } from "./EnrollmentEditSheet";
import { EnrollSheet } from "./EnrollSheet";

interface Row extends EnrollmentRecord {
  _person: string;
  _service: string;
  _batch: string;
  _rate: string;
}

export function EnrollmentsView() {
  const tools = useToolsSlot();
  const users = useUsers();
  const services = useServices();
  const enrollments = useEnrollments();
  const del = useDeleteEnrollment();
  const update = useUpdateEnrollment();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [ending, setEnding] = useState<Row | null>(null);
  const today = todayLocal();
  const pauseToggle = async (r: Row, resume: boolean) => {
    try {
      await update.mutateAsync({ enrolmentId: r.EnrolmentID, patch: actionPatch(resume ? "resume" : "pause", today) });
      toast.success(resume ? "Enrollment resumed." : "Enrollment paused. Hidden from the schedule.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  };
  const [group, setGroup] = useQueryState("group", parseAsString.withDefault("Student"));
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const deferredQ = useDeferredValue(q);
  const [enrolling, setEnrolling] = useState(false);
  const [startAgain, setStartAgain] = useState<Row | null>(null); // TKT-0515: an ended enrollment to begin again as a new one
  // TKT-0528: the Enroll button of a service on the Services page arrives here with ?enroll=<ServiceID> and opens the sheet with that service chosen
  const [enrollService, setEnrollService] = useQueryState("enroll", parseAsString.withDefault(""));
  const [editing, setEditing] = useState<EnrollmentRecord | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);

  const g = (ALL_GROUPS as readonly string[]).includes(group) ? group : "Student";
  const people = useMemo<UserRecord[]>(() => (users.data ?? []).filter((u) => (ALL_GROUPS as readonly string[]).includes(roleGroupOf(u) as string)), [users.data]);
  const svcList = useMemo<ServiceRecord[]>(() => services.data ?? [], [services.data]);

  const nameOf = (id: string) => people.find((u) => u.UserID === id)?.Name || id;
  const serviceOf = (id: string) => svcList.find((s) => s.ServiceID === id);

  const rows = useMemo<Row[]>(() => {
    const inGroup = new Set(people.filter((u) => roleGroupOf(u) === g).map((u) => u.UserID));
    const needle = deferredQ.trim().toLowerCase();
    return (enrollments.data ?? [])
      .filter((e) => inGroup.has(e.UserID))
      .map<Row>((e) => {
        const svc = serviceOf(e.ServiceID);
        const batch = batchesFor(svc).find((b) => b.BatchID === e.BatchID);
        const rate = e.Currency ? `${e.Currency} ${(rateById(svc, e.BatchID, e.RateID) as { Rate?: number | string } | undefined)?.Rate ?? ""}` : "";
        return { ...e, _person: nameOf(e.UserID), _service: svc?.Name ?? e.ServiceID, _batch: batch?.BatchName || e.BatchID || "No batch", _rate: rate };
      })
      .filter((r) => !needle || r._person.toLowerCase().includes(needle) || r._service.toLowerCase().includes(needle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollments.data, people, svcList, g, deferredQ]);

  const columns = useMemo<Column<Row>[]>(
    () => [
      { id: "person", header: "Person", width: 150, sortValue: (r) => r._person, tip: (r) => r._person, cell: (r) => <strong className="u2-strong">{r._person}</strong> },
      { id: "service", header: "Service", width: 220, sortValue: (r) => r._service, tip: (r) => r._service, cell: (r) => {
        const st = enrollmentState(r, today);
        const note = typeof r.AdminNote === "string" ? r.AdminNote : "";
        return (
          <>
            <span className={`u2-estate u2-estate--${st}`} title={st[0]!.toUpperCase() + st.slice(1)} aria-hidden="true" />
            <span className="u2-visually-hidden">{st}: </span>
            {r._service}
            {note && <span className="u2-enote" title={note} aria-label={`Note: ${note}`}>Note</span>}
          </>
        );
      } },
      { id: "batch", header: "Batch", width: 70, sortValue: (r) => r._batch, cell: (r) => r._batch },
      { id: "rate", header: "Rate", width: 90, numeric: true, sortValue: (r) => r._rate, cell: (r) => r._rate || "Not set" },
      { id: "start", header: "Start", width: 100, numeric: true, sortValue: (r) => r.StartDate ?? "", cell: (r) => (r.StartDate ? (formatDate(r.StartDate) as string) : "Not set") },
      { id: "end", header: "End", width: 100, numeric: true, sortValue: (r) => r.EndDate ?? "", cell: (r) => (r.EndDate ? (formatDate(r.EndDate) as string) : "Ongoing") },
      {
        id: "actions", header: "", title: "Actions", width: 280,
        cell: (r) => {
          const st = enrollmentState(r, today);
          return (
          <span className="u2-rowactions">
            <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
              Edit
            </Button>
            {st !== "ended" && (
              <Button size="sm" variant="ghost" onClick={() => void pauseToggle(r, st === "paused")}>
                {st === "paused" ? "Resume" : "Pause"}
              </Button>
            )}
            {st !== "ended" && (
              <Button size="sm" variant="ghost" onClick={() => setEnding(r)}>
                End
              </Button>
            )}
            {st === "ended" && (
              <Button size="sm" variant="ghost" title="Enroll again as a new enrollment, starting today. This one stays as history." onClick={() => setStartAgain(r)}>
                Start again
              </Button>
            )}
            <Button size="sm" variant="ghost" className="u2-danger-text" onClick={() => setRemoving(r)}>
              Delete
            </Button>
          </span>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today],
  );

  // TKT-0458: one person's enrollments close into one line. A value shows on that line only when all of their rows agree on it.
  const nest = useMemo(
    () => ({
      column: "person",
      by: (r: Row) => r.UserID,
      cell: (columnId: string, list: Row[]) => {
        const same = (get: (r: Row) => string) => (list.every((r) => get(r) === get(list[0]!)) ? get(list[0]!) : "");
        if (columnId === "person") return <strong className="u2-strong">{list[0]!._person}</strong>;
        if (columnId === "service") return <span className="u2-muted">{list.length} services</span>;
        if (columnId === "batch") return same((r) => r._batch);
        if (columnId === "start") return same((r) => (r.StartDate ? (formatDate(r.StartDate) as string) : "Not set"));
        if (columnId === "end") return same((r) => (r.EndDate ? (formatDate(r.EndDate) as string) : "Ongoing"));
        return "";
      },
    }),
    [],
  );

  const loading = users.isPending || services.isPending || enrollments.isPending;
  const failed = users.error ?? services.error ?? enrollments.error;
  const counts = useMemo(() => {
    const byUser = new Map(people.map((u) => [u.UserID, roleGroupOf(u) as string]));
    const m = new Map<string, number>();
    for (const e of enrollments.data ?? []) m.set(byUser.get(e.UserID) ?? "", (m.get(byUser.get(e.UserID) ?? "") ?? 0) + 1);
    return m;
  }, [people, enrollments.data]);

  return (
    <section className="u2-accounts">
      <h1>Enrollments</h1>
      <div className="u2-seg" role="tablist" aria-label="Enrollment group">
        {ALL_GROUPS.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={name === g} className="u2-seg__btn" onClick={() => { setSelected(new Set()); void setGroup(name); }}>
            {name}
            <span className="u2-seg__count">{counts.get(name) ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="u2-toolbar">
        <input type="search" className="u2-search" placeholder={`Search ${g.toLowerCase()} enrollments…`} aria-label="Search enrollments" value={q} onChange={(e) => void setQ(e.target.value || null)} />
        {tools.slotEl}
      </div>

      {selected.size > 0 && <EnrollBulkBar selected={rows.filter((r) => selected.has(r.EnrolmentID))} onClear={() => setSelected(new Set())} />}
      {failed ? (
        <div role="alert" className="u2-errorbox">
          Could not load enrollments: {failed.message}
        </div>
      ) : (
        <DataTable toolsInto={tools.slot} caption={`${g} enrollments`} toolbarEnd={<Button variant="primary" onClick={() => setEnrolling(true)}>Enroll a {g}</Button>} rows={rows} columns={columns} rowKey={(r) => r.EnrolmentID} selected={selected} onSelectedChange={setSelected} nest={nest} loading={loading} initialSort={{ id: "person", dir: "asc" }} emptyText={`No ${g.toLowerCase()} enrollments yet.`} />
      )}

      <EnrollSheet open={enrolling || !!startAgain || (!!enrollService && !services.isPending && !users.isPending)} group={g} initialServiceId={enrollService || undefined} initial={startAgain ? startAgainInitial(startAgain, today) : undefined} people={people.filter((u) => roleGroupOf(u) === g)} services={svcList} onClose={() => { setEnrolling(false); setStartAgain(null); void setEnrollService(null); }} />
      <EnrollmentEditSheet enrollment={editing} users={people} services={svcList} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!ending}
        onOpenChange={(o) => !o && setEnding(null)}
        title="End enrollment?"
        description={ending ? `End ${ending._person}'s enrollment in ${ending._service} today (${today})? It leaves the schedule from tomorrow.` : ""}
        confirmLabel="Yes, end"
        danger
        onConfirm={async () => {
          if (!ending) return;
          await update.mutateAsync({ enrolmentId: ending.EnrolmentID, patch: actionPatch("end", today) });
          toast.success("Enrollment ended.");
        }}
      />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove enrollment?"
        description={removing ? `Remove ${removing._person}'s enrollment in ${removing._service}?` : ""}
        confirmLabel="Yes, remove"
        danger
        onConfirm={async () => {
          if (!removing) return;
          await del.mutateAsync(removing.EnrolmentID);
          toast.success("Enrollment removed.");
        }}
      />
    </section>
  );
}
