// TKT-0455: past-paper and solved-paper lists, PDFs and listening audio from the private Hugging Face dataset, so they work with the solver PC off.
// The files are put there by scripts/ops/solver_files_to_hf.py. Anything not in the dataset returns null and the PC answers, as before.
import { HF_DATASET_URL } from "./solverGrading.js";
import { datasetPath } from "./solverFilePaths.mjs";
import { isYearlyReadyComponent } from "../prototypes/mcq-digitizer/yearlyReady.mjs";

const LISTS = { "yearly-library": "files/index/yearly-papers.json", "solved-library": "files/index/solved-library.json" };
const PATH_FIELDS = ["qpPath", "msPath", "erPath", "audioPath", "sampleResponsePath", "znotesPath"];
const LIST_TTL_MS = 10 * 60_000;

/** The same tree with every paper passed through `change`; a change returning null drops the paper, and empty branches go with it. */
function mapPapers(library, change) {
  const out = {};
  for (const [board, subjects] of Object.entries(library || {})) {
    for (const [subject, components] of Object.entries(subjects)) {
      for (const [component, papers] of Object.entries(components)) {
        const kept = papers.map((p) => change(p, component)).filter(Boolean);
        if (kept.length) ((out[board] ||= {})[subject] ||= {})[component] = kept;
      }
    }
  }
  return out;
}

/** What the browser is given: never a path on the PC. A yearly paper only says which files it has. */
const PUBLIC = {
  "yearly-library": (p, component) => (isYearlyReadyComponent(component) ? Object.fromEntries(Object.entries(p).map(([k, v]) => [k, PATH_FIELDS.includes(k) && v ? true : v])) : null),
  "solved-library": (p) => (p.path ? { solvedId: p.solvedId, title: p.title, kind: p.kind, pages: p.pages } : null),
};

/** @param {{ env?: Record<string, string | undefined>, fetchImpl?: typeof fetch, now?: () => number }} [opts] */
export function createFileStore({ env = process.env, fetchImpl = (...a) => fetch(...a), now = () => Date.now() } = {}) {
  const kept = new Map(); // list name -> { at, raw }
  const auth = () => ({ Authorization: `Bearer ${env.HF_READ_TOKEN}` });

  async function raw(name) {
    const have = kept.get(name);
    if (have && now() - have.at < LIST_TTL_MS) return have.raw;
    if (!env.HF_READ_TOKEN) return null;
    try {
      const res = await fetchImpl(`${HF_DATASET_URL}/${LISTS[name]}`, { headers: auth(), signal: AbortSignal.timeout(30_000) });
      if (!res.ok) return have?.raw ?? null;
      const data = await res.json();
      kept.set(name, { at: now(), raw: data });
      return data;
    } catch {
      return have?.raw ?? null;
    }
  }

  async function list(name) {
    const data = await raw(name);
    return data ? mapPapers(data, PUBLIC[name]) : null;
  }

  /** The dataset path of the file a request asks for, or null. The path comes from the list entry only, never from the request. */
  async function fileFor(subPath, id, kind) {
    const name = subPath === "solved-pdf" ? "solved-library" : "yearly-library";
    for (const subjects of Object.values((await raw(name)) || {})) {
      for (const components of Object.values(subjects)) {
        for (const [component, papers] of Object.entries(components)) {
          const p = papers.find((x) => (x.paperId ?? x.solvedId) === id);
          if (!p) continue;
          if (subPath === "solved-pdf") return datasetPath(p.path);
          if (!isYearlyReadyComponent(component)) return null;
          if (subPath === "yearly-audio") return datasetPath(p.audioPath);
          return datasetPath(kind === "qp" ? p.qpPath : kind === "ms" ? p.msPath : p.erPath || p.znotesPath || p.sampleResponsePath);
        }
      }
    }
    return null;
  }

  /** A short-lived address the browser can download from without the token ({ url }), the file itself when the dataset sends it directly ({ res }), or null. */
  async function open(path, range) {
    let url = `${HF_DATASET_URL}/${path.split("/").map(encodeURIComponent).join("/")}`;
    const home = new URL(url).host;
    try {
      for (let hop = 0; hop < 4; hop++) {
        const res = await fetchImpl(url, { headers: { ...auth(), ...(range ? { Range: range } : {}) }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
        if (res.status === 200 || res.status === 206) return { res };
        const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
        if (!next) return null;
        url = new URL(next, url).href;
        if (new URL(url).host !== home) return { url }; // the storage service: the address is already signed
      }
    } catch {
      return null;
    }
    return null;
  }

  return { list, fileFor, open };
}

export const fileStore = createFileStore();
export const CLOUD_FILE_ROUTES = new Set(["yearly-pdf", "yearly-audio", "solved-pdf"]);
