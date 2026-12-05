// TKT-0449: the syllabus chapters Study Resources lists for a person, so a chapter with no lecture notes yet still shows (as "No lecture notes yet"), like the Recordings page.
import all from "./syllabusChapters.json";
import { scopeKey } from "./dcNotesScope.js";

/** "IGCSE Biology 0610": the heading of a subject on the page (the same words the notes use for their subject). */
export const subjectLabel = (c) => `${c.level} ${c.subject} ${c.code}`;

/**
 * The chapters a viewer may see, in syllabus order: [{ scope, subject, chapter, title }]. `keys` is the set of scope keys the viewer may see (null: Management, every subject).
 * One line per subject and chapter number (some syllabuses repeat a number for a second paper; the first title stands for it), and rows whose title is only a number are dropped.
 */
export function chaptersFor(keys, rows = all) {
  const seen = new Set();
  const out = [];
  for (const c of rows) {
    const scope = scopeKey(c.level, c.subject);
    if (keys !== null && !keys.has(scope)) continue;
    const title = String(c.title || "").trim();
    if (!title || title === String(c.chapter).trim()) continue;
    const id = `${c.code}|${c.chapter}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ scope, subject: subjectLabel(c), chapter: String(c.chapter), title });
  }
  return out;
}
