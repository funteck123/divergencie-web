import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";
import { countChapters, mergeResources } from "@/ui2/features/studyresources/resourceLogic";

/** TKT-0449 (Management dashboard): how much of the syllabus has lecture notes. One row per syllabus chapter, a row for notes that fit no chapter, and per-subject totals. */
export interface ChapterNoteRow {
  key: string;
  curriculum: string;
  course: string;
  /** The chapter number or code ("16", "B1"), "" for the row of notes that fit no chapter. */
  no: string;
  chapter: string;
  notes: number;
  titles: string[];
  /** Position of the chapter in its syllabus, to sort by. */
  order: number;
  /** A real syllabus chapter, not the "Other" row. */
  inSyllabus: boolean;
}
export interface SubjectNoteRow { key: string; curriculum: string; course: string; chapters: number; withNotes: number; notes: number; text: string }
export interface NoteTotals { notes: number; chapters: number; withNotes: number; withoutNotes: number; subjects: number; subjectsWithNotes: number; pages: number }

/** "IGCSE Physics 0625" -> IGCSE and "Physics 0625"; "A Level Physics 9702" -> A Level and "Physics 9702". */
export function splitSubject(label: string): { curriculum: string; course: string } {
  if (label.startsWith("A Level ")) return { curriculum: "A Level", course: label.slice(8) };
  const i = label.indexOf(" ");
  return i > 0 && label.slice(0, i) === "IGCSE" ? { curriculum: "IGCSE", course: label.slice(i + 1) } : { curriculum: "—", course: label };
}

export function chapterNoteRows(notes: readonly DcNote[], chapters: readonly DcChapter[]): ChapterNoteRow[] {
  const syllabus = new Set(chapters.map((c) => `${c.subject}|${c.chapter}`));
  const out: ChapterNoteRow[] = [];
  for (const [subject, rows] of mergeResources(notes, chapters)) {
    const { curriculum, course } = splitSubject(subject);
    rows.forEach((r, i) => {
      const inSyllabus = syllabus.has(r.key);
      const [first, ...rest] = r.label.split(" ");
      out.push({ key: r.key, curriculum, course, no: inSyllabus ? first! : "", chapter: inSyllabus ? rest.join(" ") : r.label === "Other" ? "Notes that fit no syllabus chapter" : r.label, notes: r.notes.length, titles: r.notes.map((n) => n.title), order: i, inSyllabus });
    });
  }
  return out;
}

export function subjectNoteRows(rows: readonly ChapterNoteRow[]): SubjectNoteRow[] {
  const m = new Map<string, SubjectNoteRow>();
  for (const r of rows) {
    const key = `${r.curriculum}|${r.course}`;
    const s = m.get(key) ?? { key, curriculum: r.curriculum, course: r.course, chapters: 0, withNotes: 0, notes: 0, text: "" };
    s.notes += r.notes;
    if (r.inSyllabus) { s.chapters += 1; if (r.notes > 0) s.withNotes += 1; }
    m.set(key, s);
  }
  return [...m.values()].map((s) => ({ ...s, text: s.chapters ? `${s.withNotes} of ${s.chapters} chapters` : "No syllabus chapters listed" }));
}

export function noteTotals(notes: readonly DcNote[], chapters: readonly DcChapter[]): NoteTotals {
  const groups = mergeResources(notes, chapters);
  const { total, withNotes } = countChapters(groups);
  const subjects = subjectNoteRows(chapterNoteRows(notes, chapters)).filter((s) => s.chapters > 0);
  return { notes: notes.length, chapters: total, withNotes, withoutNotes: total - withNotes, subjects: subjects.length, subjectsWithNotes: subjects.filter((s) => s.withNotes > 0).length, pages: notes.reduce((n, x) => n + (Number(x.pages) || 0), 0) };
}
