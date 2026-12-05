import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";

export interface ChapterRow { key: string; label: string; notes: DcNote[]; missing: boolean }
export type SubjectGroup = readonly [subject: string, chapters: ChapterRow[]];

const kindOf = (n: DcNote) => n.kind || "DC Notes";

/** Does this note belong to this syllabus chapter? By chapter number, or by the number or code the note's chapter text starts with ("B1 Cells"). */
const isChapterOf = (n: DcNote, id: string) => (n.chapterNo != null && String(n.chapterNo) === id) || (n.chapter ?? "").split(" ")[0] === id;

/**
 * TKT-0449: subject, then every chapter in syllabus order. A chapter with notes lists them; a chapter with none is marked missing.
 * A note joins a syllabus subject by its subject text, else by its scope; notes that fit no syllabus chapter go under "Other" in their subject (or in a subject of their own).
 * While the person searches or picks a type, only chapters with a matching note show (a missing chapter matches nothing).
 */
export function mergeResources(notes: readonly DcNote[], chapters: readonly DcChapter[], opts: { find?: string; kind?: string } = {}): SubjectGroup[] {
  const needle = (opts.find ?? "").trim().toLowerCase();
  const filtering = !!needle || !!opts.kind;
  const shown = notes.filter((n) => (!opts.kind || kindOf(n) === opts.kind) && (!needle || `${n.title} ${n.subject} ${n.chapter ?? ""}`.toLowerCase().includes(needle)));

  const subjects = new Map<string, { scope: string; rows: Map<string, ChapterRow>; other: DcNote[] }>();
  for (const c of chapters) {
    const g = subjects.get(c.subject) ?? { scope: c.scope, rows: new Map(), other: [] };
    g.rows.set(c.chapter, { key: `${c.subject}|${c.chapter}`, label: `${c.chapter} ${c.title}`, notes: [], missing: true });
    subjects.set(c.subject, g);
  }
  const free = new Map<string, { scope: string; rows: Map<string, ChapterRow>; other: DcNote[] }>();
  for (const n of shown) {
    const subject = n.subject || "Other";
    const g = subjects.get(subject) ?? [...subjects.values()].find((x) => !!n.scope && x.scope === n.scope);
    if (!g) {
      const f = free.get(subject) ?? { scope: n.scope ?? "", rows: new Map(), other: [] };
      const label = n.chapter || "Other";
      const row = f.rows.get(label) ?? { key: `${subject}|${label}`, label, notes: [], missing: false };
      row.notes.push(n);
      f.rows.set(label, row);
      free.set(subject, f);
      continue;
    }
    const row = [...g.rows.entries()].find(([id]) => isChapterOf(n, id))?.[1];
    if (row) { row.notes.push(n); row.missing = false; } else g.other.push(n);
  }

  const out: SubjectGroup[] = [];
  for (const [subject, g] of subjects) {
    let rows = [...g.rows.values()];
    if (g.other.length) rows.push({ key: `${subject}|Other`, label: "Other", notes: g.other, missing: false });
    if (filtering) rows = rows.filter((r) => r.notes.length > 0);
    if (rows.length) out.push([subject, rows]);
  }
  for (const [subject, f] of free) {
    const rows = [...f.rows.values()].sort((a, b) => (a.notes[0]!.chapterNo ?? 999) - (b.notes[0]!.chapterNo ?? 999));
    out.push([subject, rows]);
  }
  return out.sort(([a], [b]) => a.localeCompare(b));
}

export const countChapters = (groups: readonly SubjectGroup[]) => {
  const rows = groups.flatMap(([, r]) => r.filter((x) => x.label !== "Other"));
  return { total: rows.length, withNotes: rows.filter((r) => !r.missing).length };
};
