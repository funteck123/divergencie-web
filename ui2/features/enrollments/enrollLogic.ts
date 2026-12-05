import { batchesOf, ratesOf } from "@/lib/billing";
import type { ServiceRecord } from "@/ui2/queries/types";

interface Batch {
  BatchID: string;
  BatchName?: string;
}
interface Rate {
  RateID: string;
  Currency: string;
  Rate: number | string;
  Description?: string;
  Group?: string;
}

export const batchesFor = (service: ServiceRecord | undefined): Batch[] => (service ? (batchesOf(service) as Batch[]) : []);

/** Rates the person may pick: a rate reserved for one group is hidden from people of another group. */
export function ratesFor(service: ServiceRecord | undefined, batchId: string, userType: string | undefined, anyService = false): Rate[] {
  if (!service) return [];
  return (ratesOf(service, batchId) as Rate[]).filter((r) => anyService || !r.Group || r.Group === userType); // TKT-0530: a flagged account sees every rate
}

/** Picking a service selects its first batch and clears the rate (the rate list depends on the batch). */
export function pickService(services: readonly ServiceRecord[], serviceId: string): { serviceId: string; batchId: string; rateId: string } {
  const svc = services.find((s) => s.ServiceID === serviceId);
  return { serviceId, batchId: batchesFor(svc)[0]?.BatchID ?? "", rateId: "" };
}

export const rateLabel = (r: Rate) => `${r.Currency} ${r.Rate}${r.Description ? ` (${r.Description})` : ""}`;

/** Message shown when some of the requested enrollments failed (same wording as classic). */
export function failureMessage(failures: readonly { serviceId: string; message: string }[], total: number, nameOf: (serviceId: string) => string): string {
  return `${failures.length} of ${total} enrollment(s) failed — ${failures.map((f) => `${nameOf(f.serviceId)}: ${f.message}`).join("; ")}`;
}

export type EnrollmentState = "ended" | "paused" | "active";
/** TKT-0517: mirrors lib/enrollmentDates.js. Ended: EndDate today or earlier (End on a row reads as ended at once). Paused: PausedAt reached and not ended. */
export function enrollmentState(e: { PausedAt?: unknown; EndDate?: unknown }, today: string): EnrollmentState {
  if (typeof e.EndDate === "string" && e.EndDate && e.EndDate <= today) return "ended";
  if (typeof e.PausedAt === "string" && e.PausedAt && e.PausedAt <= today) return "paused";
  return "active";
}

export type BulkAction = "pause" | "resume" | "end";
/** The PATCH body each row action sends. */
export const actionPatch = (a: BulkAction, today: string): Record<string, string> => (a === "pause" ? { pausedAt: today } : a === "resume" ? { pausedAt: "" } : { endDate: today });
/** The rows an action changes: pause only live ones, resume only paused ones, end all that have not ended. */
export const appliesTo = (a: BulkAction, state: EnrollmentState): boolean => (a === "pause" ? state === "active" : a === "resume" ? state === "paused" : state !== "ended");
export const todayLocal = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** TKT-0515: what "Start again" puts in the Enroll sheet for an ended enrollment: the same person, service, batch and rate, starting today, no end date. The old record is not touched. */
export interface EnrollInitial { userId: string; serviceId: string; batchId: string; rateId: string; startDate: string }
export const startAgainInitial = (e: { UserID: string; ServiceID: string; BatchID?: string; RateID?: string }, today: string): EnrollInitial => ({ userId: e.UserID, serviceId: e.ServiceID, batchId: e.BatchID ?? "", rateId: e.RateID ?? "", startDate: today });
