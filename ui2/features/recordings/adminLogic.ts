/** Pure rules of the Management Recordings tab: one row per recording, from the catalogue joined with what the portal's library holds. */
import type { RecordingRecord } from "@/ui2/queries/recordings";

export interface DatasetRow {
  key: string; title: string; curriculum: string; subject: string; code: string; component: string; chapterNo: string; chapter: string; date: string; batch: string;
  instructor: string; category: string; youtubeId: string; hold: string; duplicate: boolean; processed: boolean; ready: boolean;
}
export type Portal = "Visible" | "Hidden" | "Not in portal";
export interface AdminRow extends DatasetRow { portal: Portal; source: "Catalogue" | "Older channel video"; mapped: boolean }

const isMapped = (r: Pick<DatasetRow, "curriculum" | "subject" | "code" | "chapter">) => !!(r.curriculum && r.subject && r.code && r.chapter);

/** Catalogue rows with their portal state, plus the videos that are in the portal but not in the catalogue (older uploads on the channel). */
export function joinRecordings(dataset: readonly DatasetRow[], library: readonly RecordingRecord[]): AdminRow[] {
  const inPortal = new Map(library.map((r) => [r.YouTubeId, r]));
  const used = new Set<string>();
  const rows: AdminRow[] = dataset.map((d) => {
    const p = d.youtubeId ? inPortal.get(d.youtubeId) : undefined;
    if (p) used.add(p.YouTubeId);
    return { ...d, portal: p ? (p.Hidden ? "Hidden" : "Visible") : "Not in portal", source: "Catalogue", mapped: isMapped(d) };
  });
  for (const p of library) {
    if (used.has(p.YouTubeId)) continue;
    const base = { key: `lib-${p.YouTubeId}`, title: p.Title, curriculum: p.Level, subject: p.Subject, code: p.SubjectCode, component: p.Component ?? "", chapterNo: p.ChapterNo > 0 ? String(p.ChapterNo) : "",
      chapter: p.ChapterName, date: p.Date, batch: p.Batch, instructor: "", category: "class", youtubeId: p.YouTubeId, hold: "", duplicate: false, processed: false, ready: false };
    rows.push({ ...base, portal: p.Hidden ? "Hidden" : "Visible", source: "Older channel video", mapped: isMapped(base) });
  }
  return rows;
}

export interface Totals { recordings: number; unique: number; mapped: number; processed: number; onYouTube: number; inPortal: number; visible: number; hidden: number }

/** Duplicates are counted once (the first copy only), so totals do not grow with extra copies of one class. */
export function totalsOf(rows: readonly AdminRow[]): Totals {
  const u = rows.filter((r) => !r.duplicate);
  const count = (f: (r: AdminRow) => boolean) => u.filter(f).length;
  return { recordings: rows.length, unique: u.length, mapped: count((r) => r.mapped), processed: count((r) => r.processed), onYouTube: count((r) => !!r.youtubeId),
    inPortal: count((r) => r.portal !== "Not in portal"), visible: count((r) => r.portal === "Visible"), hidden: count((r) => r.portal === "Hidden") };
}

export interface ChapterRow extends Omit<Totals, "unique" | "mapped" | "hidden"> { key: string; curriculum: string; course: string; chapterNo: string; chapter: string }

/** One line per curriculum, course and chapter (one chapter per name, as the library shows it). Unmapped recordings are gathered under "(not set)". */
/** One syllabus chapter, from lib/syllabusChapters.json through /api/recordings/syllabus-chapters. */
export interface SyllabusChapter { level: string; subject: string; code: string; component: string; chapter: string; title: string }

export function byChapter(rows: readonly AdminRow[], syllabus: readonly SyllabusChapter[] = []): ChapterRow[] {
  const m = new Map<string, AdminRow[]>();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const r of rows) {
    if (r.duplicate) continue;
    const key = [r.curriculum || "(not set)", r.code || r.subject || "(not set)", norm(r.chapter)].join("|");
    m.set(key, [...(m.get(key) ?? []), r]);
  }
  const out = [...m].map(([key, list]) => {
    const first = list.find((r) => r.chapter) ?? list[0]!;
    const t = totalsOf(list);
    return { key, curriculum: first.curriculum || "(not set)", course: [first.subject, first.code].filter(Boolean).join(" ") || "(not set)", chapterNo: list.map((r) => r.chapterNo).find(Boolean) ?? "",
      chapter: first.chapter || "(not set)", recordings: t.recordings, processed: t.processed, onYouTube: t.onYouTube, inPortal: t.inPortal, visible: t.visible };
  });
  // TKT-0514: every chapter of every subject is listed, also those with no recording yet (a row of zeros), so the gaps are visible.
  const seen = new Set(out.map((r) => `${r.course.split(" ").pop()}|${Number(r.chapterNo)}`));
  for (const s of syllabus) {
    if (seen.has(`${s.code}|${Number(s.chapter)}`)) continue;
    out.push({ key: `syllabus|${s.code}|${s.chapter}`, curriculum: s.level, course: `${s.subject} ${s.code}`, chapterNo: s.chapter, chapter: s.title, recordings: 0, processed: 0, onYouTube: 0, inPortal: 0, visible: 0 });
  }
  return out;
}
