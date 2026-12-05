import type { QueryClient } from "@tanstack/react-query";
import { readBundle } from "@/ui2/features/solver/bundleCache";
import { solverLibraryQuery } from "@/ui2/features/solver/bundleQuery";
import { enrollmentsQuery } from "./enrollments";
import { servicesQuery } from "./services";
import { usersQuery } from "./users";

export type PrefetchKind = "solver" | "admin";
/** Which background loads a signed-in account type gets (TKT-0502). Other types load as before. */
export const prefetchKinds = (userType: string): PrefetchKind[] => (userType === "Student" ? ["solver"] : userType === "Management" ? ["admin"] : []);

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
    }
  }
}
