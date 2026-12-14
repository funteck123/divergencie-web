// TKT-0455: "View QP PDF / MS PDF" of a topical worksheet from the private dataset (files/topical/<driveId>.pdf), with no PC. Same download name as the PC gives.
import { fileStore } from "./solverFiles.js";

const SAFE_ID = /^[A-Za-z0-9_-]{10,100}$/;

/** @param {string} search @param {{ store?: any, fetchImpl?: typeof fetch }} [deps] @returns {Promise<{ body: any, headers: Record<string, string> } | null>} null when the dataset has no such file (the caller asks the PC). */
export async function topicalPdf(search, { store = fileStore, fetchImpl = (...a) => fetch(...a) } = {}) {
  const q = new URLSearchParams(search);
  const id = q.get("fileId") || "";
  if (!SAFE_ID.test(id)) return null;
  const file = await store.open(`files/topical/${id}.pdf`);
  if (!file) return null;
  const res = file.res || (await fetchImpl(file.url, { signal: AbortSignal.timeout(30_000) }).catch(() => null)); // the signed address carries no file name, so it is streamed
  if (!res || res.status !== 200 || !res.body) return null;
  const name = (q.get("filename") || id).replace(/[^A-Za-z0-9 ._-]/g, "_").slice(0, 150) || id;
  return { body: res.body, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "private, no-store" } };
}
