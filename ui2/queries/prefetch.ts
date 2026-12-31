import type { QueryClient } from "@tanstack/react-query";
import { readBundle } from "@/ui2/features/solver/bundleCache";
import { solverLibraryQuery } from "@/ui2/features/solver/bundleQuery";
import { enrollmentsQuery } from "./enrollments";
import { servicesQuery } from "./services";
import { usersQuery } from "./users";
import { announcementsQuery } from "./announcements";
import { auditLogQuery } from "./audit";
import { billsQuery } from "./billing";
import { dcNotesQuery } from "./dcnotes";
import { leadsQuery, meBundleQuery, pendingRequestsQuery, regFormsQuery } from "./pipeline";
import { recordingsQuery } from "./recordings";
import { allAttendanceQuery, rescheduleRequestsQuery, scheduleQuery } from "./schedule";
import { templatesQuery } from "./templates";
import { ticketsQuery } from "./tickets";

export type PrefetchKind = "solver" | "admin";
/** Which background loads a signed-in account type gets (TKT-0502). Other types load as before. */
export const prefetchKinds = (userType: string): PrefetchKind[] => (userType === "Student" ? ["solver"] : userType === "Management" ? ["admin"] : []);

/** The other Management tabs, smallest wait first. Fetched after the page in front has had its turn, two at a time, so the first visit to a tab shows its data at once. */
async function warmTabs(qc: QueryClient) {
  const jobs = [scheduleQuery, leadsQuery, regFormsQuery, pendingRequestsQuery, rescheduleRequestsQuery, billsQuery("invoice"), allAttendanceQuery, billsQuery("paycheck"),
    ticketsQuery, announcementsQuery, templatesQuery, recordingsQuery, auditLogQuery(50, 0, "", ""), dcNotesQuery].map((q) => () => qc.prefetchQuery(q as Parameters<QueryClient["prefetchQuery"]>[0]));
  // the Pipeline asks for each trial and interview account on its own
  jobs.push(async () => {
    const users = await qc.ensureQueryData(usersQuery).catch(() => []);
    for (const u of users) if (/^(TrialAcc|(Teacher|Staff|Ambassador)InterviewAcc)$/.test(u.UserType)) await qc.prefetchQuery(meBundleQuery(u.UserID));
  });
  const next = async (): Promise<void> => { const job = jobs.shift(); if (job) { await job(); await next(); } };
  await Promise.all([next(), next()]);
}
const saveData = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * Starts the loads a person's next screens need, behind the page they are on, so those screens open from the cache with no spinner.
 * prefetchQuery does nothing for data that is still fresh, and a failure is swallowed (the screen then loads as usual).
 */
export function prefetchFor(qc: QueryClient, user: { UserID: string; UserType: string }): void {
  for (const kind of prefetchKinds(user.UserType)) {
    if (kind === "solver") {
      const saved = typeof window === "undefined" ? null : readBundle(user.UserID);
      void qc.prefetchQuery(solverLibraryQuery(user.UserID, saved));
    } else {
      void qc.prefetchQuery(usersQuery);
      void qc.prefetchQuery(servicesQuery);
      void qc.prefetchQuery(enrollmentsQuery);
      if (typeof window !== "undefined" && !saveData()) window.setTimeout(() => void warmTabs(qc), 1500);
    }
  }
}
