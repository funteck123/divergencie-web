import type { RecordingRecord } from "@/ui2/queries/recordings";

/** One course the student can watch: a subject, and its component when the subject has several (9709 Pure 1 and 9709 Statistics 1 are two courses). */
export interface CourseOption {
  key: string;
  label: string;
  /** The curriculum, "IGCSE" or "A Level" (TKT-0552), and the name the Subject dropdown shows: "Physics 0625". */
  level: string;
  short: string;
  count: number;
}
export interface ChapterGroup {
  key: string;
  chapterNo: number;
  name: string;
  heading: string;
  rows: RecordingRecord[];
}

export const courseKeyOf = (r: Pick<RecordingRecord, "SubjectCode" | "Component">) => `${r.SubjectCode}|${r.Component ?? ""}`;

/** "A Level Mathematics 9709 · Pure Mathematics 1" */
export const courseLabel = (r: Pick<RecordingRecord, "Level" | "Subject" | "SubjectCode" | "Component">) =>
  `${[r.Level, r.Subject, r.SubjectCode].filter(Boolean).join(" ")}${r.Component ? ` · ${r.Component}` : ""}`;

/** "Physics 0625", with the component when a subject has several ("Mathematics 9709 · Pure Mathematics 1"). */
export const courseShort = (r: Pick<RecordingRecord, "Subject" | "SubjectCode" | "Component">) =>
  `${[r.Subject, r.SubjectCode].filter(Boolean).join(" ")}${r.Component ? ` · ${r.Component}` : ""}`;

const LEVEL_ORDER = ["IGCSE", "A Level"];
/** The curricula a person has courses in, IGCSE first. */
export function levelsOf(courses: readonly CourseOption[]): string[] {
  const set = [...new Set(courses.map((c) => c.level || "Other"))];
  return set.sort((a, b) => (LEVEL_ORDER.indexOf(a) + 1 || 99) - (LEVEL_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
}
export const coursesInLevel = (courses: readonly CourseOption[], level: string) => courses.filter((c) => (c.level || "Other") === level);

export function coursesOf(rows: readonly RecordingRecord[]): CourseOption[] {
  const m = new Map<string, CourseOption>();
  for (const r of rows) {
    const k = courseKeyOf(r);
    const cur = m.get(k);
    if (cur) cur.count++;
    else m.set(k, { key: k, label: courseLabel(r), level: r.Level || "", short: courseShort(r), count: 1 });
  }
  return [...m.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Only the chosen course's recordings, narrowed by the search text. */
export function filterRecordings(rows: readonly RecordingRecord[], opts: { q: string; course: string }): RecordingRecord[] {
  const q = opts.q.trim().toLowerCase();
  return rows.filter((r) => courseKeyOf(r) === opts.course && (!q || `${r.Title} ${r.ChapterName} ${r.Batch}`.toLowerCase().includes(q)));
}

/** "Motion forces and energy" and "Motion, forces and energy" are one chapter: compare names without punctuation or case. */
export const chapterKey = (name: string) => (name || "Other recordings").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * One group per chapter NAME, in syllabus order, lessons inside in teaching order (by date, then the number in the title). A group takes the chapter number and
 * the spelling most of its recordings use, so older recordings filed without a number join their chapter. Call it with one course's rows.
 */
export function groupByChapter(rows: readonly RecordingRecord[]): ChapterGroup[] {
  const m = new Map<string, RecordingRecord[]>();
  for (const r of rows) {
    const key = chapterKey(r.ChapterName);
    m.set(key, [...(m.get(key) ?? []), r]);
  }
  const most = <T,>(list: readonly T[]) => [...list].sort((a, b) => list.filter((x) => x === b).length - list.filter((x) => x === a).length)[0];
  const groups = [...m].map(([key, list]) => {
    const chapterNo = most(list.map((r) => r.ChapterNo).filter((n) => n > 0)) ?? 0;
    const name = most(list.map((r) => r.ChapterName).filter(Boolean)) ?? "Other recordings";
    const sorted = [...list].sort((a, b) => (a.Date || "9999").localeCompare(b.Date || "9999") || a.Title.localeCompare(b.Title, undefined, { numeric: true }));
    return { key, chapterNo, name, heading: `${chapterNo > 0 ? `Chapter ${chapterNo} · ` : ""}${name}`, rows: sorted };
  });
  return groups.sort((a, b) => (a.chapterNo || 999) - (b.chapterNo || 999) || a.name.localeCompare(b.name));
}

export const watchedCount = (rows: readonly RecordingRecord[], watched: Readonly<Record<string, string>>) => rows.filter((r) => watched[r.RecordingID]).length;

/** Watched enough to count, from the player's own clock: 80 per cent of the video (the owner chose this, and a button as well). */
export const WATCHED_AT = 0.8;
export const reachedWatched = (currentTime: unknown, duration: unknown) =>
  typeof currentTime === "number" && typeof duration === "number" && duration > 0 && currentTime / duration >= WATCHED_AT;

/** The lesson before and after the current one, walking through the chapters in order. */
export function neighbours(groups: readonly ChapterGroup[], id: string | undefined): { prev?: RecordingRecord; next?: RecordingRecord; index: number; total: number } {
  const flat = groups.flatMap((g) => g.rows);
  const i = flat.findIndex((r) => r.RecordingID === id);
  return { prev: i > 0 ? flat[i - 1] : undefined, next: i >= 0 ? flat[i + 1] : undefined, index: i, total: flat.length };
}

export function durationLabel(min: number): string {
  if (!(min > 0)) return "";
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/** The embed address: the privacy-friendly YouTube host, no related videos from other channels. */
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&enablejsapi=1`;
