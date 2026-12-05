import { loadLibraryBundle, type LibraryBundle } from "@/ui2/queries/solver";
import { writeBundle } from "./bundleCache";

/** TKT-0502: the Question Solver's library query, one definition for the solver screen and for the background prefetch after login (same key, same fetch, same saved copy). */
export const SOLVER_LIBRARY_STALE_MS = 5 * 60_000; // the library changes rarely; a fresh copy is not asked for again for five minutes
export const solverLibraryQuery = (account: string, saved?: { at: number; bundle: LibraryBundle } | null) => ({
  queryKey: ["solver-library"] as const,
  queryFn: async () => { const b = await loadLibraryBundle(true); writeBundle(account, b); return b; },
  staleTime: SOLVER_LIBRARY_STALE_MS,
  ...(saved ? { initialData: saved.bundle, initialDataUpdatedAt: saved.at } : {}),
});
