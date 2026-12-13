// TKT-0463 (owner, 30 Nov 2026): notes, examiner reports, yearly papers and solved papers follow the same rule as practice questions. A person sees and opens
// only the subjects (and AS or A2 papers) they are enrolled in; Management sees everything. Hiding a paper in the list is not enough, so every way of opening
// one by its id is checked here too.

/** The two lists of papers, and how each file route names the list its id belongs to. */
export const PAPER_LISTS = ["yearly-library", "solved-library"];
const OPENERS = {
  "yearly-pdf": { list: "yearly-library", param: "paperId" },
  "yearly-audio": { list: "yearly-library", param: "paperId" },
  "yearly-digitize": { list: "yearly-library", param: "paperId" },
  "solved-pdf": { list: "solved-library", param: "id" },
};

/** Which list and which id a request is opening, or null when the route opens no listed paper. `bodyText` is the POST body. */
export function paperAsked(subPath, search, bodyText) {
  // The worksheet service matches its file routes by how the address starts, so anything starting like one is checked as one.
  const how = Object.entries(OPENERS).find(([route]) => subPath.startsWith(route))?.[1];
  if (!how) return null;
  let id = null;
  if (bodyText !== undefined) {
    try { id = JSON.parse(bodyText)?.[how.param]; } catch { /* not JSON: no id, so nothing is opened */ }
  } else {
    const all = new URLSearchParams(search).getAll(how.param);
    id = all.length === 1 ? all[0] : null; // a repeated parameter could be read differently by the two servers
  }
  return { list: how.list, id: typeof id === "string" && id ? id : null };
}

/** Is a paper with this id anywhere in this (already narrowed) library? Solved entries call it `solvedId`, yearly ones `paperId`. */
export function libraryHas(library, id) {
  return Object.values(library || {}).some((subjects) =>
    Object.values(subjects || {}).some((components) => Object.values(components || {}).some((papers) => Array.isArray(papers) && papers.some((p) => (p.paperId ?? p.solvedId ?? p.id) === id))),
  );
}

// The yearly list is large and changes rarely, so one copy is kept for a minute per server instance.
const kept = new Map();
export async function paperList(base, name, fresh = false) {
  const key = `${base}/api/${name}`;
  const have = kept.get(key);
  if (!fresh && have && Date.now() - have.at < 60_000) return have.data;
  const res = await fetch(key, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`list ${res.status}`);
  const data = await res.json();
  kept.set(key, { at: Date.now(), data });
  return data;
}
export const forgetPaperLists = () => kept.clear();
