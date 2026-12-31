// TKT-0479: the last data of this tab is kept, so a reload or a revisit shows it at once and refreshes quietly, with no loading screen.
// Kept in sessionStorage (gone when the tab closes), per signed-in account, and wiped on sign out. Nothing is written for a signed-out page.
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query";

export const PREFIX = "u2.q:";
const MAX_CHARS = 2_500_000; // sessionStorage holds about 5 MB; leave room, and skip saving rather than fail
const MAX_AGE_MS = 30 * 60_000;
/** Pictures and papers are large and cheap to ask again; they are not kept. */
const SKIP = new Set(["syllabus", "solver-paper", "dataset-image"]);

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export function accountKey(local: Pick<Storage, "getItem">): string | null {
  try {
    const user = JSON.parse(local.getItem("dcp1_user") ?? "null") as { UserID?: string } | null;
    return user?.UserID ? `${PREFIX}${user.UserID}` : null;
  } catch {
    return null;
  }
}

export function saveCache(client: QueryClient, store: Store, key: string, now = Date.now()) {
  const state = dehydrate(client, { shouldDehydrateQuery: (q) => q.state.status === "success" && !SKIP.has(String(q.queryKey[0])) });
  // over the limit, the biggest tables are left out (they are fetched again) so the rest still opens at once
  const sized = state.queries.map((q) => ({ q, n: JSON.stringify(q).length })).sort((a, b) => a.n - b.n);
  let total = 0;
  state.queries = sized.filter((x) => (total += x.n) <= MAX_CHARS).map((x) => x.q);
  const text = JSON.stringify({ at: now, state });
  try {
    store.setItem(key, text);
  } catch {
    try { store.removeItem(key); } catch { /* storage is off: nothing is kept */ }
  }
}

export function restoreCache(client: QueryClient, store: Store, key: string, now = Date.now()): boolean {
  try {
    const saved = JSON.parse(store.getItem(key) ?? "null") as { at: number; state: unknown } | null;
    if (!saved || now - saved.at > MAX_AGE_MS) return false;
    hydrate(client, saved.state); // restored data keeps its own time, so anything older than 30 s is fetched again behind the screen
    return true;
  } catch {
    return false;
  }
}

export function clearCaches(store: Store) {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k?.startsWith(PREFIX)) keys.push(k); }
  for (const k of keys) store.removeItem(k);
}
