import type { AttemptMeta, AttemptRow, GradeResult, Library, McqQuestion, SearchHit, SolvedLibrary, SubjectMeta, TopicalPaper, YearlyLibrary, YearlyPaper } from "./solverTypes";

// ---- chapter and title parsing (ported from the classic Question Solver) --------------------------------

const CHAPTER_PATTERNS = [/Ch(\d+(?:\.\d+)?)/i, /^(\d+(?:\.\d+)?)[-\s]/];
export function chapterOf(title: string | undefined): string | null {
  for (const pat of CHAPTER_PATTERNS) {
    const m = pat.exec(title || "");
    if (m) return m[1] as string;
  }
  return null;
}
const WORKSHEET_NUMBER = /Worksheet\s*(\d+)/i;
const CHAPTER_NAME_PATTERNS: { re: RegExp; clean: (s: string) => string }[] = [
  { re: /Ch\d+(?:\.\d+)?\s+(.+?)\s*\(MCQ\)/i, clean: (s) => s.trim() },
  { re: /^\d+(?:\.\d+)?-(.+?)-_ial-cie-chemistry$/i, clean: (s) => s.replace(/_+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase()) },
  { re: /Ch\d+(?:\.\d+)?\s+(.+?)\s*\([^)]*\)\s*Worksheet\b/i, clean: (s) => s.trim() },
];
export function chapterNameOf(title: string | undefined): string | null {
  for (const { re, clean } of CHAPTER_NAME_PATTERNS) {
    const m = re.exec(title || "");
    if (m) return clean(m[1] as string);
  }
  return null;
}
/** "3 Atomic structure" when the title has both a chapter number and a name, else just the number, else null. */
export function chapterKey(title: string | undefined): string | null {
  const num = chapterOf(title);
  if (!num) return null;
  const name = chapterNameOf(title);
  return name ? `${num} ${name}` : num;
}
/** Chapter, then worksheet number, then title: the order papers are listed in. */
export function comparePapers(a: TopicalPaper, b: TopicalPaper): number {
  const key = (t: string): [number, number, string] => {
    const ch = parseFloat(chapterOf(t) ?? "");
    const ws = WORKSHEET_NUMBER.exec(t || "");
    return [Number.isNaN(ch) ? Infinity : ch, ws ? parseInt(ws[1] as string, 10) : 0, t || ""];
  };
  const [an, aw, at] = key(a.title);
  const [bn, bw, bt] = key(b.title);
  if (an !== bn) return an === Infinity ? 1 : bn === Infinity ? -1 : an - bn;
  if (aw !== bw) return aw - bw;
  return at.localeCompare(bt);
}
export function naturalQuestionSort(a: string, b: string): number {
  const parse = (s: string): [number, string] => {
    const m = /^(\d+)(.*)$/.exec(String(s ?? ""));
    return m ? [parseInt(m[1] as string, 10), m[2] as string] : [Infinity, String(s ?? "")];
  };
  const [an, as] = parse(a);
  const [bn, bs] = parse(b);
  return an !== bn ? (an === Infinity ? 1 : bn === Infinity ? -1 : an - bn) : as.localeCompare(bs);
}
export const formatTimer = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

// ---- picker options ----------------------------------------------------------------------------------------

/** DC's own practice papers (25 Nov 2026) are multiple choice in every subject, whatever the subject's Cambridge multiple choice component is. */
export const DC_PRACTICE_COMPONENT = "DC Practice";
export const isStructuredComponent = (meta: SubjectMeta, board: string, subject: string, component: string) => {
  if (component === DC_PRACTICE_COMPONENT) return false;
  const entry = meta[board]?.[subject];
  return !!entry && component !== entry.mcqComponent;
};
export const boardsOf = (lib: Library, yearly: YearlyLibrary, solved: SolvedLibrary = {}) => [...new Set([...Object.keys(lib), ...Object.keys(yearly), ...Object.keys(solved)])];
export const subjectsOf = (lib: Library, yearly: YearlyLibrary, board: string, solved: SolvedLibrary = {}) => [...new Set([...Object.keys(lib[board] ?? {}), ...Object.keys(yearly[board] ?? {}), ...Object.keys(solved[board] ?? {})])];
/** Components with at least one worksheet first, then components that only have yearly papers, then components that only have solved papers. */
export function componentsOf(lib: Library, yearly: YearlyLibrary, board: string, subject: string, solved: SolvedLibrary = {}): string[] {
  const topical = lib[board]?.[subject] ?? {};
  const nonEmpty = Object.keys(topical).filter((c) => (topical[c] ?? []).length > 0);
  const yearlyOnly = Object.keys(yearly[board]?.[subject] ?? {}).filter((c) => !nonEmpty.includes(c));
  const solvedOnly = Object.keys(solved[board]?.[subject] ?? {}).filter((c) => !nonEmpty.includes(c) && !yearlyOnly.includes(c));
  return [...nonEmpty, ...yearlyOnly, ...solvedOnly];
}
export type PaperType = "topical" | "yearly" | "solved";
export const PAPER_TYPES: readonly PaperType[] = ["topical", "yearly", "solved"];
export const PAPER_TYPE_LABEL: Record<PaperType, string> = { topical: "Topical worksheets", yearly: "Yearly past papers", solved: "Solved practical papers" };
export type TypeCounts = Record<PaperType, number>;
/**
 * Which Paper Type choices the picker offers, and the one to start on. The choice is shown whenever the subject has more than one kind of paper
 * somewhere, even when this component has only one: the student then sees why a list is empty and can switch (TKT-0337). The picker starts on the
 * first kind this component actually has, so a component without topical worksheets opens on its yearly or solved papers (TKT-0379).
 */
export function paperTypeChoices(here: TypeCounts, subjectHas: Record<PaperType, boolean>): { show: boolean; options: PaperType[]; value: PaperType } {
  const options = PAPER_TYPES.filter((t) => subjectHas[t]);
  if (options.length === 0) return { show: false, options: ["topical"], value: "topical" };
  return { show: options.length > 1, options: [...options], value: options.find((t) => here[t] > 0) ?? (options[0] as PaperType) };
}
/** Which kinds of paper the subject has anywhere, in any component. */
export function subjectHasTypes(lib: Library, yearly: YearlyLibrary, solved: SolvedLibrary, board: string, subject: string): Record<PaperType, boolean> {
  const has = (o: Record<string, readonly unknown[]> | undefined) => Object.values(o ?? {}).some((l) => l.length > 0);
  return { topical: has(lib[board]?.[subject]), yearly: has(yearly[board]?.[subject]), solved: has(solved[board]?.[subject]) };
}
/** The chapters of a component's topical worksheets in chapter order, each with how many worksheets it has (TKT-0336). */
/**
 * The picker's chapter of a worksheet (TKT-0416). IGCSE Physics files its electricity worksheets as Ch4.2 Electrical Quantities, Ch4.3 Electric Circuits,
 * Ch4.3 Digital Electronics (a second topic under the same number) and Ch4.4 Dangers of Electricity. A student sees one chapter, Electricity, so these
 * four sections share one picker group. Magnetism (Ch4.1, Ch4.5) and every other chapter keep their own number.
 */
export const ELECTRICITY_GROUP = "4:electricity";
const ELECTRICITY_SECTION = /\bIGCSE Physics Ch4\.[234]\b/i;
export function pickerChapterOf(title: string | undefined): string | null {
  return ELECTRICITY_SECTION.test(title || "") ? ELECTRICITY_GROUP : chapterOf(title);
}
export function topicalChapters(papers: readonly TopicalPaper[]): { key: string; label: string; count: number }[] {
  const m = new Map<string, { key: string; label: string; count: number; sort: number }>();
  for (const p of papers) {
    const num = chapterOf(p.title);
    const group = pickerChapterOf(p.title);
    const key = group ?? "~"; // "~" groups worksheets with no chapter number
    const cur = m.get(key) ?? (group === ELECTRICITY_GROUP
      ? { key, label: "Ch 4: Electricity", count: 0, sort: 4.2 }
      : { key, label: num ? (chapterNameOf(p.title) ? `Ch ${num}: ${chapterNameOf(p.title)}` : `Ch ${num}`) : "Other worksheets", count: 0, sort: num ? parseFloat(num) : Infinity });
    cur.count += 1;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => a.sort - b.sort).map(({ key, label, count }) => ({ key, label, count }));
}
/** The reading-only components open a PDF instead of starting a quiz. */
export const isReadingComponent = (component: string) => component === "Examiner Report" || component.startsWith("ZNotes: ") || component.startsWith("Sample Response: ");
export function fetchButtonLabel(component: string): string {
  return component === "Examiner Report" ? "View examiner report" : component.startsWith("ZNotes: ") ? "View notes" : component.startsWith("Sample Response: ") ? "View sample responses" : "Fetch this paper and start";
}
export const yearsOf = (papers: readonly YearlyPaper[]) => [...new Set(papers.map((p) => p.year))].sort((a, b) => b - a);
export const sessionsOf = (papers: readonly YearlyPaper[], year: number) => [...new Set(papers.filter((p) => p.year === year).map((p) => p.session))];
export const yearlyPaperLabel = (p: YearlyPaper) => (p.variant ? `Paper ${p.variant}` : "Examiner Report");

/** paperId to a readable title, from every source the solver has (worksheets, yearly papers, the account's own history). */
export function titleIndex(lib: Library, yearly: YearlyLibrary, extra: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const subjects of Object.values(lib)) for (const comps of Object.values(subjects)) for (const papers of Object.values(comps)) for (const p of papers) out[p.qpId] = p.title;
  for (const subjects of Object.values(yearly)) for (const comps of Object.values(subjects)) for (const papers of Object.values(comps)) for (const p of papers) if (p.paperId) out[p.paperId] = p.title;
  for (const [id, t] of Object.entries(extra)) if (!(id in out)) out[id] = t;
  return out;
}
/** `${subject}::${chapterNumber}` to the chapter's name, so a bare "3" can be shown as "3 Atomic structure". */
export function chapterNames(lib: Library, titlesById: Record<string, string> = {}, subjectsById: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (subject: string, title: string) => {
    const n = chapterOf(title);
    const name = chapterNameOf(title);
    if (n && name && !out[`${subject}::${n}`]) out[`${subject}::${n}`] = name;
  };
  for (const [board, subjects] of Object.entries(lib)) for (const [subject, comps] of Object.entries(subjects)) for (const papers of Object.values(comps)) for (const p of papers) add(`${board} ${subject}`, p.title);
  for (const [id, t] of Object.entries(titlesById)) if (subjectsById[id]) add(subjectsById[id] as string, t);
  return out;
}
export function chapterLabel(names: Record<string, string>, subject: string, chapter: string | null | undefined): string {
  if (!chapter) return "—";
  if (/\s/.test(chapter)) return chapter;
  const name = names[`${subject}::${chapter}`];
  return name ? `${chapter} ${name}` : chapter;
}

// ---- grading and results -----------------------------------------------------------------------------------

export type Verdict = "correct" | "incorrect" | "unanswered" | "unmatched";
export interface McqResult extends McqQuestion { studentAnswer: string | null; verdict: Verdict; flagged: boolean }

/** Verdict per question: unmatched when the mark scheme gave no single answer, unanswered when nothing was picked. */
export function gradeMcq(quiz: readonly McqQuestion[], answers: Readonly<Record<string, string>>, flags: ReadonlySet<string>): { results: McqResult[]; correct: number; gradable: number; attemptedGradable: number } {
  const results = quiz.map<McqResult>((q) => {
    const studentAnswer = answers[q.questionNumber] ?? null;
    const verdict: Verdict = !q.correctAnswer ? "unmatched" : !studentAnswer ? "unanswered" : studentAnswer === q.correctAnswer ? "correct" : "incorrect";
    return { ...q, studentAnswer, verdict, flagged: flags.has(q.questionNumber) };
  });
  return { results, correct: results.filter((r) => r.verdict === "correct").length, gradable: quiz.filter((q) => q.correctAnswer).length, attemptedGradable: results.filter((r) => r.verdict === "correct" || r.verdict === "incorrect").length };
}
/** A structured answer counts only with full marks. Questions that cannot be auto-graded are left out of the total. */
export function scoreStructured(graded: readonly GradeResult[]): { gradable: GradeResult[]; correct: number } {
  const gradable = graded.filter((g) => !g.ungradable);
  return { gradable, correct: gradable.filter((g) => g.marksAwarded === g.marksAvailable && g.marksAvailable > 0).length };
}
export const isFullMarks = (g: GradeResult) => !g.ungradable && g.marksAwarded === g.marksAvailable && g.marksAvailable > 0;

export interface MistakeItem { questionNumber: string; verdict: string }
/** The body of POST /api/mcq/mistakes: only questions that were really answered (correct or incorrect) are sent. */
export function mistakeResults<T extends MistakeItem>(items: readonly T[]) {
  const rows = items as readonly (T & Record<string, unknown>)[];
  return rows
    .filter((r) => r.verdict === "correct" || r.verdict === "incorrect")
    .map((r) => {
      const out: Record<string, unknown> = { questionNumber: r.questionNumber, correct: r.verdict === "correct" };
      if (r.studentAnswer !== undefined) for (const k of ["studentAnswer", "marksAwarded", "marksAvailable", "remark", "lineFeedback", "markBreakdown", "styleChecklist", "fullMarkAnswer", "lowConfidence", "flagged", "correctAnswer", "studentAnswerImage"]) out[k] = r[k];
      return out;
    });
}

// ---- progress ------------------------------------------------------------------------------------------------

export const pctOf = (a: Pick<AttemptRow, "score" | "total_questions">) => (a.total_questions > 0 && a.score != null ? (a.score / a.total_questions) * 100 : 0);
export const isGraded = (a: AttemptRow) => a.mode !== "practice" && a.score != null;
export interface ProgressScope { subject: string; chapter: string }
export const attemptMatches = (a: AttemptRow, s: ProgressScope) => (!s.subject || a.subject === s.subject) && (!s.chapter || a.chapter === s.chapter);
/** The lines of the progress chart: each student's graded attempts in order, with the viewer's own kept apart. */
export function seriesByAccount(all: readonly AttemptRow[], s: ProgressScope, me: string): { mine: AttemptRow[]; others: Record<string, AttemptRow[]> } {
  const mine: AttemptRow[] = [];
  const others: Record<string, AttemptRow[]> = {};
  for (const a of all) {
    if (!attemptMatches(a, s) || !isGraded(a)) continue;
    if (a.account_id === me) mine.push(a);
    else (others[a.account_id] ||= []).push(a);
  }
  return { mine, others };
}
export interface HistoryRow { id: string | undefined; paperId: string; mode: "Practice" | "Test"; score: string; percent: string; time: string; when: string; chapter: string; canView: boolean }
const YEARLY_SESSION: Record<string, string> = { m: "Feb/Mar", s: "May/Jun", w: "Oct/Nov" };
/**
 * A yearly past paper has no chapter, so it is named by the paper: "Past paper Oct/Nov 2024, Paper 22" (TKT-0350, it used to read
 * "Unknown chapter"). Same rule as prototypes/mcq-digitizer/paperLabel.mjs, which does it for the mistakes chart on the server.
 * Null when the id is not a yearly paper id (a topical worksheet id is a Drive file id).
 */
export function yearlyPaperName(paperId: string | null | undefined): string | null {
  const m = /^(\d{4})_([smw])(\d{2})_(\d{1,2})$/i.exec(String(paperId ?? ""));
  if (!m) return null;
  const yy = Number(m[3]);
  return `Past paper ${YEARLY_SESSION[(m[2] as string).toLowerCase()]} ${yy >= 90 ? 1900 + yy : 2000 + yy}, Paper ${m[4]}`;
}
export function historyRows(mine: readonly AttemptRow[], chapter: (subject: string, ch: string | null) => string): HistoryRow[] {
  return [...mine].reverse().map((a) => {
    const practice = a.mode === "practice" || a.score == null;
    return {
      id: a.id, paperId: a.paper_id, mode: practice ? "Practice" : "Test", chapter: a.chapter ? chapter(a.subject, a.chapter) : (yearlyPaperName(a.paper_id) ?? "—"), canView: !practice && !!a.id,
      score: practice ? "—" : `${a.score} / ${a.total_questions}`, percent: practice ? "—" : `${Math.round(((a.score as number) / a.total_questions) * 1000) / 10}%`,
      time: a.time_taken_seconds != null ? formatTimer(a.time_taken_seconds) : "—", when: a.submitted_at ? new Date(a.submitted_at).toLocaleString() : "",
    };
  });
}

export interface AutosaveRecord {
  v: 1; acct: string; kind: "mcq" | "structured"; paperKey: string; savedAt: number; elapsed: number; answers?: Record<string, string>; flags?: string[]; texts?: Record<string, string>;
  /** TKT-0442: where a written test stood when the page closed. Older records, and the classic page, simply lack these. */
  ended?: boolean; marking?: boolean; selfMarks?: Record<string, { awarded: string; outOf: string; note: string }>; graded?: Record<string, { result: GradeResult; text: string }>;
}
export const AUTOSAVE_KEY = "mcqTestAutosave.v1"; // the same key as the classic Question Solver, so an attempt started in one UI can be resumed in the other
/** One saved attempt per account and paper, so starting a second paper no longer throws the first away. The single classic slot above is still written, so the classic page can resume too. */
export const SAVES_KEY = "u2SolverSaves.v1";
export const AUTOSAVE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const saveSlot = (account: string, paperKey: string) => `${account}|${paperKey}`;
/** Drop saves older than the limit, so the store never grows without end. */
export function pruneSaves(all: Readonly<Record<string, AutosaveRecord>>, now = Date.now()): Record<string, AutosaveRecord> {
  return Object.fromEntries(Object.entries(all).filter(([, r]) => r && now - r.savedAt < AUTOSAVE_MAX_AGE_MS));
}
/** The save for this paper: the per-paper store first, then the classic single slot. */
export function findSave(all: Readonly<Record<string, AutosaveRecord>>, legacy: AutosaveRecord | null, account: string, kind: "mcq" | "structured", meta: AttemptMeta | null, now = Date.now()): AutosaveRecord | null {
  const own = meta ? all[saveSlot(account, meta.paperId)] : undefined;
  if (resumable(own ?? null, kind, account, meta, now)) return own as AutosaveRecord;
  return resumable(legacy, kind, account, meta, now) ? legacy : null;
}
/** May this saved attempt be offered for resuming? Same account, same kind of quiz, same paper, under a week old. */
export function resumable(rec: AutosaveRecord | null, kind: "mcq" | "structured", account: string, meta: AttemptMeta | null, now = Date.now()): rec is AutosaveRecord {
  return !!rec && rec.v === 1 && rec.kind === kind && rec.acct === account && !!meta && rec.paperKey === meta.paperId && now - rec.savedAt < AUTOSAVE_MAX_AGE_MS;
}

/** The two or more words a search needs before it asks the server (one letter would match half the library). */
export const MIN_SEARCH_LENGTH = 2;
export const searchQueryOf = (raw: string): string => raw.replace(/\s+/g, " ").trim();

/** What opening a search hit needs, in the same shape the library picker passes on (a topical worksheet; the hit names its own component). */
export function hitToPick(h: SearchHit): { paper: TopicalPaper; structured: boolean; meta: AttemptMeta; component: string } | null {
  if (!h.msId) return null; // no mark scheme: the paper cannot be marked, same rule as the picker
  return { paper: { qpId: h.qpId, msId: h.msId, title: h.title }, structured: h.structured, meta: { subject: `${h.board} ${h.subject}`, chapter: chapterKey(h.title), paperId: h.qpId }, component: h.component };
}

/**
 * The file name a downloaded document is saved under (TKT-0426): the label the person chose, made safe for any phone or computer
 * (no slashes or other characters a file system refuses), with one ".pdf" at the end. An empty label gives "document.pdf".
 */
export function pdfFileName(label: string | undefined): string {
  const base = String(label ?? "")
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .trim();
  return `${base || "document"}.pdf`;
}

/**
 * TKT-0436: the real size of a PNG sent as a data URL, read from its header (the first 24 bytes), without decoding the picture.
 * Question pictures load lazily. An image that has not loaded yet is 0 px tall, so the page was a few thousand px shorter than it
 * finally is and grew as the pictures arrived. On an iPad that height change cut short a swipe. Giving the image its real width
 * and height lets the browser keep the space free from the start. Returns {} when the size cannot be read (not a PNG data URL).
 */
export function imageBox(src: string | undefined): { width?: number; height?: number } {
  const prefix = "data:image/png;base64,";
  if (!src || !src.startsWith(prefix)) return {};
  try {
    const bytes = atob(src.slice(prefix.length, prefix.length + 32));
    const isPng = bytes.charCodeAt(0) === 0x89 && bytes.slice(1, 4) === "PNG" && bytes.slice(12, 16) === "IHDR";
    if (!isPng) return {};
    const u32 = (i: number) => ((bytes.charCodeAt(i) << 24) | (bytes.charCodeAt(i + 1) << 16) | (bytes.charCodeAt(i + 2) << 8) | bytes.charCodeAt(i + 3)) >>> 0;
    const width = u32(16), height = u32(20);
    return width > 0 && height > 0 ? { width, height } : {};
  } catch {
    return {};
  }
}
