export interface TopicalPaper { qpId: string; msId?: string; title: string; /** TKT-0420: a saved copy of this worksheet exists, so it opens even when the main Question Solver is off. */ cached?: boolean }
export interface YearlyPaper { paperId: string; year: number; session: string; variant?: string; title: string; component?: string; audioPath?: string }
export type Library = Record<string, Record<string, Record<string, TopicalPaper[]>>>;
export type YearlyLibrary = Record<string, Record<string, Record<string, YearlyPaper[]>>>;
/** A solved practical document (worked solutions, compiled mark schemes, practical booklets, examiner comments). It opens as a PDF; there is no quiz. */
export interface SolvedItem { solvedId: string; title: string; kind: string; pages: number }
export type SolvedLibrary = Record<string, Record<string, Record<string, SolvedItem[]>>>;
export type SubjectMeta = Record<string, Record<string, { mcqComponent?: string }>>;

export interface McqQuestion { questionNumber: string; image: string; optionLetters: string[]; correctAnswer?: string | null; /** DC papers only: a picture of the worked solution, shown after the answer is known. */ solutionImage?: string; _origin?: { paperId: string; subject: string; chapter: string | null } }
export interface DigitizeResult { questions: McqQuestion[]; ambiguousAnswerKey?: unknown[]; /** TKT-0420: this reply came from the saved copy, not the live Question Solver. */ fromCache?: boolean }
export interface StructuredItem { questionNumber: string; qImage: string; msImage: string | null }

/** What a result needs to remember about the paper being attempted (null for a manual upload, which is never tracked). */
export interface AttemptMeta { subject: string; chapter: string | null; paperId: string }

export interface LineFeedback { step: string; correct: boolean; mistake?: string; correctAlternative?: string }
export interface MarkBreakdown { markLabel?: string; awarded: boolean; evidence?: string; whatWasNeeded?: string }
export interface StyleItem { device?: string; present: boolean; evidence?: string }
export interface GradeResult {
  questionNumber: string;
  ungradable?: boolean;
  reason?: string;
  marksAwarded: number;
  marksAvailable: number;
  remark?: string;
  studentAnswerVerbatim?: string;
  lineFeedback?: LineFeedback[];
  markBreakdown?: MarkBreakdown[];
  styleChecklist?: StyleItem[];
  fullMarkAnswer?: string;
  /** TKT-0563: the student's own answer rewritten to earn every mark (handwritten answers only). */
  betterAnswer?: string;
  lowConfidence?: boolean;
}

export interface AttemptRow { id?: string; account_id: string; subject: string; chapter: string | null; paper_id: string; mode: string; score: number | null; total_questions: number; time_taken_seconds: number | null; submitted_at?: string }
export interface RankEntry { accountId: string; name: string; attempts: number; avgPercent?: number; totalCorrect?: number; uniquePapers?: number; uniqueQuestions?: number }
export interface Scope { byAvgPercent: RankEntry[]; byTotalCorrect: RankEntry[] }
export interface Leaderboard { overall: RankEntry[]; bySubject: Record<string, Scope>; byChapter: Record<string, Record<string, Scope>>; byPaper: Record<string, Scope> }
export interface QuestionResponse { question_number: string; marks_awarded: number | null; marks_available: number | null; remark?: string; flagged?: boolean; student_answer?: string; correct_answer?: string; line_feedback?: LineFeedback[]; mark_breakdown?: MarkBreakdown[]; style_checklist?: StyleItem[]; full_mark_answer?: string; /** TKT-0563: where the picture of a handwritten answer is kept. */ student_answer_image?: string | null }

/** One question found by the text search (TKT-0237). `msId` is null when no mark scheme was found for the paper. */
export interface SearchHit { qpId: string; msId: string | null; board: string; subject: string; component: string; title: string; questionNumber: string; structured: boolean; snippet: string }

/** TKT-0445: one self-marked attempt in the teacher's list, with the student's total and the newest teacher check if there is one. */
export interface SelfMarkedItem { attemptId: string; accountId: string; accountName: string; subject: string; chapter: string | null; paperId: string; createdAt: string; questions: number; awarded: number; available: number; check: { by: string; at: string; awarded: number; available: number; questions: number } | null }
