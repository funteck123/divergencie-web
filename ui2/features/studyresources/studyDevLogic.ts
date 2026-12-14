import type { ChapterRow, SubjectGroup } from "./resourceLogic";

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

/** "IGCSE Physics 0625" as the past-paper library files it: board "IGCSE", subject "Physics". */
export function libraryKey(subject: string): { board: string; name: string } {
  return { board: levelOf(subject) === "IGCSE" ? "IGCSE" : "A Levels", name: shortName(subject).replace(/\s+\d{4}$/, "") };
}

export interface ExtraPaper { paperId: string; title: string; group: "ZNotes" | "Sample responses"; component: string }
/** TKT-0592: the part of a component name that matters in a column ("ZNotes: Alternative to Practical" -> "ATP"). */
export const shortComponent = (component: string) => component.replace(/^(ZNotes|Sample Response):\s*/, "").replace(/^Alternative to Practical$/, "ATP");
/** TKT-0570: the ZNotes and sample responses the Question Solver lists for this subject, shown here too (they stay there for now). */
export function extraPapers(library: Record<string, Record<string, Record<string, readonly { paperId: string; title: string }[]>>> | undefined, subject: string): ExtraPaper[] {
  const { board, name } = libraryKey(subject);
  return Object.entries(library?.[board]?.[name] ?? {}).flatMap(([component, papers]) => {
    const group = component.startsWith("ZNotes: ") ? "ZNotes" : component.startsWith("Sample Response: ") ? "Sample responses" : null;
    return group ? papers.map((p) => ({ paperId: p.paperId, title: p.title, group, component: shortComponent(component) } as const)) : [];
  });
}
