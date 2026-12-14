import { createClient } from "@supabase/supabase-js";
import { mayReadSavedWork } from "./solverViewers.js";
import {
  InvalidAttemptError, InvalidMistakeResultsError, getAllProgress, getLeaderboard, getMistakeChartData, getProgressForAccount,
  getQuestionResponsesForAttempt, getUnresolvedMistakes, recordAttempt, recordQuestionResults, scoresClient, setScoresClient,
} from "../prototypes/mcq-digitizer/scoresCore.mjs";
import { InvalidCheckError, listSelfMarked, recordTeacherCheck } from "../prototypes/mcq-digitizer/selfMarked.mjs";

// TKT-0455 phase 1: attempts, progress, mistakes, the leaderboard and "view my answers" are answered by the website itself, straight from
// the database, so they work when the Question Solver service on the PC is slow or off. The functions are the same ones the service
// uses (prototypes/mcq-digitizer/scoresCore.mjs), so both give the same answers.
let client = null;
setScoresClient(() => {
  if (client) return client;
  const url = process.env.V7_SUPABASE_URL, key = process.env.V7_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
});

export const SCORE_PATHS = {
  GET: new Set(["progress/all", "progress", "leaderboard", "mistakes/chart", "mistakes", "question-responses", "self-marked"]),
  POST: new Set(["attempts", "mistakes", "teacher-check"]),
};

const ok = (body) => ({ status: 200, body });
const bad = (error, status = 400) => ({ status, body: { error } });
// TKT-0445 / TKT-0455: only a teacher or Management lists self-marked papers and saves a check; the name on a check is the signed-in teacher's, never one the browser sent.
const isChecker = (session) => session.userType === "Teacher" || session.userType === "Management";
async function teacherName(session) {
  try {
    const { readCollections } = await import("./db.js");
    return (await readCollections(["users"])).users?.find((u) => u.UserID === session.userId)?.Name || session.userId;
  } catch {
    return session.userId;
  }
}

/**
 * Answers one score request, or returns null when the path is not a score path (the caller then forwards it as before).
 * `session` is the signed-in person: a write is always recorded under that person's own account, whatever the browser sent,
 * except Management, who may record for another account. One person's attempt list, mistakes and saved answers are read only by those in
 * lib/solverViewers.js; the graphs (everyone's scores, the leaderboard, the mistake chart) are open to any signed-in person.
 */
export async function scoresReply(method, session, subPath, search, bodyText) {
  if (!SCORE_PATHS[method]?.has(subPath)) return null;
  const q = new URLSearchParams(search || "");
  try {
    if (method === "GET") {
      if (subPath === "self-marked") return isChecker(session) ? ok({ items: await listSelfMarked(scoresClient()) }) : bad("Teachers and Management only.", 403);
      if (subPath === "progress/all") return ok({ attempts: await getAllProgress() });
      if (subPath === "leaderboard") return ok(await getLeaderboard());
      const account = q.get("account");
      if (!account) return bad("account query param is required.");
      if (subPath !== "mistakes/chart" && !(await mayReadSavedWork(session, account))) return bad("You can only open your own saved work.", 403);
      if (subPath === "progress") return ok({ attempts: await getProgressForAccount(account) });
      if (subPath === "mistakes/chart") return ok({ chart: await getMistakeChartData(account) });
      if (subPath === "mistakes") return ok({ mistakes: await getUnresolvedMistakes(account, q.get("subject") || undefined) });
      const attemptId = q.get("attemptId");
      if (!attemptId) return bad("account and attemptId query params are required.");
      return ok({ responses: await getQuestionResponsesForAttempt(account, attemptId) });
    }
    let body;
    try { body = JSON.parse(bodyText || ""); } catch { return bad("Request body must be valid JSON."); }
    if (!body || typeof body !== "object") return bad("Request body must be valid JSON.");
    if (subPath === "teacher-check") {
      if (!isChecker(session)) return bad("Teachers and Management only.", 403);
      return ok(await recordTeacherCheck(scoresClient(), { attemptId: body.attemptId, teacherName: await teacherName(session), rows: body.rows }));
    }
    const own = session.userType === "Management" && body.accountId ? body.accountId : session.userId;
    if (subPath === "attempts") {
      const { accountName, subject, chapter, paperId, score, totalQuestions, timeTakenSeconds, mode } = body;
      if (!subject || !paperId || totalQuestions == null || (mode !== "practice" && score == null)) {
        return bad('subject, paperId, and totalQuestions are required (score is also required unless mode is "practice").');
      }
      return ok({ attempt: await recordAttempt({ accountId: own, accountName, subject, chapter, paperId, score, totalQuestions, timeTakenSeconds, mode }) });
    }
    const { accountName, subject, chapter, paperId, results, attemptId } = body;
    if (!subject || !paperId) return bad("subject and paperId are required.");
    await recordQuestionResults({ accountId: own, accountName, subject, chapter, paperId, results, attemptId });
    return ok({ ok: true });
  } catch (e) {
    return bad(e.message, e instanceof InvalidAttemptError || e instanceof InvalidMistakeResultsError || e instanceof InvalidCheckError ? 400 : 500);
  }
}
