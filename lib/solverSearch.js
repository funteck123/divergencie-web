// TKT-0455 phase 2: the Question Solver's question search answered by the website itself, not through the PC service.
// The text of every library question (with its paper's component, answer sheet and title already merged in) is one gzip file in the private "solver-cache"
// bucket, written by scripts/ops/build_search_entries.mjs. This module reads it once per server instance, builds the same word index the PC service builds
// (prototypes/mcq-digitizer/searchIndex.mjs, about 1.5 s for 17,000 questions) and keeps it in memory for an hour. Any problem answers null, and the route
// then asks the PC service as before: the saved copy must never break the live path.
import { createClient } from "@supabase/supabase-js";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { buildIndex, search } from "../prototypes/mcq-digitizer/searchIndex.mjs";
import { CACHE_BUCKET } from "./solverCacheCore.js";

export const SEARCH_ENTRIES_PATH = "search/entries.json.gz";
const TTL_MS = 60 * 60_000;
const gunzip = promisify(zlib.gunzip);
let client = null;
const supabase = () => (client ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));
let memo = { at: 0, index: null, loading: null };

/** Turns the stored entries into a word index. Exported for tests. */
export const indexFromEntries = (entries) => buildIndex(Array.isArray(entries) ? entries : []);

async function load() {
  const { data, error } = await supabase().storage.from(CACHE_BUCKET).download(SEARCH_ENTRIES_PATH);
  if (error || !data) return null;
  const entries = JSON.parse((await gunzip(Buffer.from(await data.arrayBuffer()))).toString("utf8"));
  const index = indexFromEntries(entries);
  return index.docs.length ? index : null;
}

/** The index, kept in memory; concurrent first requests share one load. null when there is none. */
export async function loadSearchIndex(now = Date.now()) {
  if (memo.index && now - memo.at < TTL_MS) return memo.index;
  if (memo.loading) return memo.loading;
  memo.loading = load()
    .then((index) => { if (index) memo = { at: now, index, loading: null }; else memo.loading = null; return index ?? memo.index; })
    .catch(() => { memo.loading = null; return memo.index; });
  return memo.loading;
}

/** The same shape the PC service's /api/search answers ({ total, results }), best 200 hits, or null when the website has no index. */
export async function searchLocal(q, { board, subject } = {}) {
  const index = await loadSearchIndex();
  if (!index) return null;
  const filter = board || subject ? (d) => (!board || d.board === board) && (!subject || d.subject === subject) : undefined;
  return search(index, String(q || "").slice(0, 200), { limit: 200, filter });
}
