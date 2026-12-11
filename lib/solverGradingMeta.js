// TKT-0455: the two small lookups the Question Solver picker needs that do not need the PC: the subject list (static) and the paper titles (from a library).
import { SUBJECT_COMPONENTS } from "../prototypes/mcq-digitizer/subjectComponents.mjs";

/** GET subject-meta: { board: { subject: { mcqComponent } } }. Built the same way as the PC's /api/subject-meta, from the same table. */
export function subjectMeta() {
  const meta = {};
  for (const [key, entry] of Object.entries(SUBJECT_COMPONENTS)) {
    const [board, subject] = key.split("|");
    meta[board] = meta[board] || {};
    meta[board][subject] = { mcqComponent: entry.mcqComponent || null };
  }
  return meta;
}

/** GET paper-titles: { titles: {qpId: title}, subjects: {qpId: "board subject"} } from a library object. Same loop as app/api/mcq/paper-titles/route.js. */
export function titlesFromLibrary(library) {
  const titles = {};
  const subjects = {};
  for (const [board, boardSubjects] of Object.entries(library || {})) {
    for (const [subject, components] of Object.entries(boardSubjects || {})) {
      for (const papers of Object.values(components || {})) {
        for (const p of Array.isArray(papers) ? papers : []) {
          if (!p?.qpId) continue;
          titles[p.qpId] = p.title;
          subjects[p.qpId] = `${board} ${subject}`;
        }
      }
    }
  }
  return { titles, subjects };
}

/**
 * Titles when the PC is off: the saved full library first, then any paper only the picture dataset knows (board, subject and title come from its index).
 * Returns null when neither source gives anything, so the caller can show the PC's own error.
 */
export async function savedTitles({ loadLibrary, loadIndex }) {
  let out = { titles: {}, subjects: {} };
  try { out = titlesFromLibrary(await loadLibrary()); } catch { /* no saved copy */ }
  try {
    for (const [qpId, e] of Object.entries(await loadIndex())) {
      if (!qpId || out.titles[qpId] || !e?.title) continue;
      out.titles[qpId] = e.title;
      out.subjects[qpId] = `${e.board} ${e.subject}`;
    }
  } catch { /* no token, or the dataset is down: the saved library alone is still an answer */ }
  return Object.keys(out.titles).length ? out : null;
}
