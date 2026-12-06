import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";
import { scopeKey } from "@/lib/dcNotesScope";
import { boardKeyOf } from "@/lib/solverLevels";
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
export interface SubjectNoteRow { key: string; curriculum: string; course: string; chapters: number; withNotes: number; notes: number; text: string; status: "Has notes" | "No notes yet"; rows: ChapterNoteRow[] }
export interface NoteTotals { notes: number; chapters: number; withNotes: number; withoutNotes: number; subjects: number; subjectsWithNotes: number }

/** A lecture note is a whiteboard export (kind empty or "DC Notes"). ZNotes, revision guides, example responses and the rest are other study resources and are never counted here. */
export const isLectureNote = (n: Pick<DcNote, "kind">): boolean => { const k = String(n.kind ?? "").trim(); return k === "" || k === "DC Notes"; };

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

/** A subject we offer that has no syllabus chapter list (a service whose subject is not in lib/syllabusChapters.json). It still gets a row. */
export interface ExtraSubject { curriculum: string; course: string }
export const curriculumOf = (course: string): string => { const k = boardKeyOf(course); return k === "a levels" ? "A Level" : k === "igcse" ? "IGCSE" : String(course || "").trim() || "Other"; };

/** Subjects of services (course + subject name) with no entry in the syllabus chapters, one per subject. */
export function serviceOnlySubjects(services: readonly { Course?: string; SubjectName?: string }[], chapters: readonly DcChapter[]): ExtraSubject[] {
  const have = new Set(chapters.map((c) => c.scope));
  const out = new Map<string, ExtraSubject>();
  for (const s of services) {
    if (!s.Course || !s.SubjectName) continue;
    const scope = scopeKey(s.Course, s.SubjectName);
    if (have.has(scope) || out.has(scope)) continue;
    out.set(scope, { curriculum: curriculumOf(s.Course), course: String(s.SubjectName).split(":")[0]!.trim() });
  }
  return [...out.values()];
}

const CURRICULUM_ORDER = ["IGCSE", "A Level"];
/** One row per subject, for EVERY subject: those with notes, those with none, and `extra` subjects that have no syllabus chapters. Curriculum order IGCSE, A Level, the rest; subjects A to Z. */
export function subjectNoteRows(rows: readonly ChapterNoteRow[], extra: readonly ExtraSubject[] = []): SubjectNoteRow[] {
  const m = new Map<string, SubjectNoteRow>();
  const get = (curriculum: string, course: string) => {
    const key = `${curriculum}|${course}`;
    const s = m.get(key) ?? { key, curriculum, course, chapters: 0, withNotes: 0, notes: 0, text: "", status: "No notes yet" as const, rows: [] };
    m.set(key, s);
    return s;
  };
  for (const r of rows) {
    const s = get(r.curriculum, r.course);
    s.notes += r.notes;
    s.rows.push(r);
    if (r.inSyllabus) { s.chapters += 1; if (r.notes > 0) s.withNotes += 1; }
  }
  for (const e of extra) get(e.curriculum, e.course);
  const rank = (c: string) => { const i = CURRICULUM_ORDER.indexOf(c); return i < 0 ? CURRICULUM_ORDER.length : i; };
  return [...m.values()]
    .map((s) => ({ ...s, status: s.notes > 0 ? ("Has notes" as const) : ("No notes yet" as const), text: s.chapters ? `${s.withNotes} of ${s.chapters} chapters have notes` : s.notes > 0 ? `${s.notes} notes, no syllabus chapters listed` : "No syllabus chapters listed" }))
    .sort((a, b) => rank(a.curriculum) - rank(b.curriculum) || a.curriculum.localeCompare(b.curriculum) || a.course.localeCompare(b.course));
}

export function noteTotals(notes: readonly DcNote[], chapters: readonly DcChapter[], extra: readonly ExtraSubject[] = []): NoteTotals {
  const groups = mergeResources(notes, chapters);
  const { total, withNotes } = countChapters(groups);
  const subjects = subjectNoteRows(chapterNoteRows(notes, chapters), extra);
  return { notes: notes.length, chapters: total, withNotes, withoutNotes: total - withNotes, subjects: subjects.length, subjectsWithNotes: subjects.filter((s) => s.withNotes > 0).length };
}

export interface GapSubject { row: SubjectNoteRow; missing: ChapterNoteRow[] }
/** The default view: only subjects that have at least one lecture note, each with the syllabus chapters that have none, in chapter order, so the gaps can be filled in order. */
export function gapSubjects(subjects: readonly SubjectNoteRow[]): GapSubject[] {
  return subjects.filter((s) => s.notes > 0).map((row) => ({ row, missing: row.rows.filter((r) => r.inSyllabus && r.notes === 0).sort((a, b) => a.order - b.order) }));
}
