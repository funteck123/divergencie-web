// The Syllabus Viewer's text and pictures, read from the private Hugging Face dataset (scripts/ops/syllabus_to_hf.py puts them there),
// so the viewer works with the PC off. Listing and tidying are the same as prototypes/syllabus-digitizer/server.mjs did.
import { HF_DATASET_URL } from "./solverGrading.js";
import { tidyTree } from "../prototypes/syllabus-digitizer/tidyTree.mjs";

const TTL_MS = 5 * 60_000;
const FILENAME_RE = /^(igcse|a-level)-(.+?)-(\d{4})-(.+)\.pdf$/;

const titleCase = (slug) =>
  slug.split("-").map((w) => (w.length <= 3 && w !== "and" ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ").replace(/\bIct\b/, "ICT").replace(/\bEsl\b/, "ESL");

export function listSyllabi(subjects) {
  return Object.keys(subjects)
    .map((filename) => {
      const m = FILENAME_RE.exec(filename);
      if (!m) return { filename, level: "unknown", subject: filename, code: "", cycle: "" };
      const [, level, slug, code, cycle] = m;
      return { filename, level: level === "igcse" ? "IGCSE" : "A Level", subject: titleCase(slug), code, cycle };
    })
    .sort((a, b) => (a.level + a.subject).localeCompare(b.level + b.subject));
}

export function createSyllabusStore({ env = process.env, fetchImpl = (...a) => fetch(...a), now = () => Date.now() } = {}) {
  let kept = null; // { at, subjects }
  const get = (path) => fetchImpl(`${HF_DATASET_URL}/syllabus/${path}`, { headers: { Authorization: `Bearer ${env.HF_READ_TOKEN}` }, signal: AbortSignal.timeout(30_000) });

  /** filename -> syllabus. The last good copy answers when the store does not; null when there has never been one. */
  async function subjects() {
    if (kept && now() - kept.at < TTL_MS) return kept.subjects;
    if (!env.HF_READ_TOKEN) return null;
    try {
      const res = await get("database.json");
      if (res.ok) kept = { at: now(), subjects: (await res.json()).subjects };
    } catch { /* keep the last good copy */ }
    return kept?.subjects ?? null;
  }

  return {
    subjects,
    async syllabus(filename) {
      const all = await subjects();
      if (!all) return null;
      return Object.hasOwn(all, filename) ? tidyTree(all[filename]) : undefined;
    },
    /** `segments` are the picture's folders and file name, already checked by upstreamTarget. */
    image: (segments) => get(["images", ...segments].map(encodeURIComponent).join("/")),
  };
}

export const syllabusStore = createSyllabusStore();
