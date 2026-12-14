import type { ChapterRow, SubjectGroup } from "./resourceLogic";

export type Design = "a" | "b" | "c";
export const designFrom = (v: string | null | undefined): Design => (v === "b" || v === "c" ? v : "a");

export const levelOf = (subject: string): "IGCSE" | "A Level" | "Other" => (/^IGCSE\b/.test(subject) ? "IGCSE" : /^(AS\b|A2\b|A Level)/.test(subject) ? "A Level" : "Other");
const shortName = (subject: string) => subject.replace(/^(IGCSE|AS and A Level|A Level|AS Level|A2 Level)\s+/, "");

export interface SubjectInfo { name: string; short: string; notes: number; chapters: number; withNotes: number }

/** One entry per subject with its counts, in A to Z order of the name shown. */
export function subjectList(groups: readonly SubjectGroup[]): SubjectInfo[] {
  return groups
    .map(([name, rows]) => ({ name, short: shortName(name), notes: rows.reduce((n, r) => n + r.notes.length, 0), chapters: rows.length, withNotes: rows.filter((r) => r.notes.length > 0).length }))
    .sort((a, b) => a.short.localeCompare(b.short) || a.name.localeCompare(b.name));
}

/** Search results as one flat list of chapters that have a match. */
export function searchRows(groups: readonly SubjectGroup[]): { key: string; subject: string; row: ChapterRow }[] {
  return groups.flatMap(([subject, rows]) => rows.filter((r) => r.notes.length > 0).map((row) => ({ key: row.key, subject, row })));
}
