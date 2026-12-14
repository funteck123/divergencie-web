import { beforeEach, describe, expect, it, vi } from "vitest";

// TKT-0455 phase 1: the website answers attempts, progress, mistakes and the leaderboard itself. The database functions are faked here.
const h = vi.hoisted(() => {
  class InvalidAttemptError extends Error {}
  class InvalidMistakeResultsError extends Error {}
  const calls: { fn: string; args: unknown[] }[] = [];
  const fail = { next: null as null | Error };
  const rec = (fn: string, value: unknown) => async (...args: unknown[]) => { calls.push({ fn, args }); if (fail.next) { const e = fail.next; fail.next = null; throw e; } return value; };
  class InvalidCheckError extends Error {}
  return { InvalidAttemptError, InvalidMistakeResultsError, InvalidCheckError, calls, fail, rec };
});
const { calls, fail, rec, InvalidAttemptError } = h;
vi.mock("../prototypes/mcq-digitizer/scoresCore.mjs", () => ({
  InvalidAttemptError: h.InvalidAttemptError, InvalidMistakeResultsError: h.InvalidMistakeResultsError, setScoresClient: () => {}, scoresClient: () => ({ fake: true }),
  getAllProgress: h.rec("getAllProgress", [{ id: 1 }]), getLeaderboard: h.rec("getLeaderboard", { top: [] }),
  getProgressForAccount: h.rec("getProgressForAccount", [{ id: 2 }]), getMistakeChartData: h.rec("getMistakeChartData", { Bio: { c: 1 } }),
  getUnresolvedMistakes: h.rec("getUnresolvedMistakes", [{ questionNumber: 3 }]), getQuestionResponsesForAttempt: h.rec("getQuestionResponsesForAttempt", [{ q: 1 }]),
  recordAttempt: h.rec("recordAttempt", { id: "A1" }), recordQuestionResults: h.rec("recordQuestionResults", undefined),
}));
vi.mock("../prototypes/mcq-digitizer/selfMarked.mjs", () => ({
  InvalidCheckError: h.InvalidCheckError, listSelfMarked: h.rec("listSelfMarked", [{ attemptId: "A1" }]), recordTeacherCheck: h.rec("recordTeacherCheck", { saved: 2 }),
}));
vi.mock("./db.js", () => ({ readCollections: async () => ({ users: [{ UserID: "TCH-1", Name: "Ms Teach" }] }) }));
import { scoresReply } from "./solverScores";

const stu = { userId: "STU-1", userType: "Student" };
const mgmt = { userId: "MGT-1", userType: "Management" };
beforeEach(() => { calls.length = 0; fail.next = null; });

describe("scoresReply", () => {
  it("refuses another student's attempt list, mistakes and answers, and reads nothing", async () => {
    for (const [path, query] of [["progress", "?account=STU-2"], ["mistakes", "?account=STU-2"], ["question-responses", "?account=STU-2&attemptId=A1"]]) {
      expect((await scoresReply("GET", stu, path as string, query as string, ""))?.status).toBe(403);
    }
    expect(calls).toEqual([]);
    expect((await scoresReply("GET", stu, "mistakes/chart", "?account=STU-2", ""))?.status).toBe(200);
  });
  it("leaves every other path to the Question Solver service", async () => {
    expect(await scoresReply("GET", stu, "library", "", "")).toBeNull();
    expect(await scoresReply("GET", stu, "attempts", "", "")).toBeNull(); // attempts is a POST path only
    expect(await scoresReply("POST", stu, "progress", "", "{}")).toBeNull();
    expect(await scoresReply("GET", stu, "question-image", "?paperId=x", "")).toBeNull();
  });
  it("reads progress, mistakes, chart, responses and the leaderboard", async () => {
    expect((await scoresReply("GET", stu, "progress", "?account=STU-1", ""))?.body).toEqual({ attempts: [{ id: 2 }] });
    expect((await scoresReply("GET", stu, "progress/all", "", ""))?.body).toEqual({ attempts: [{ id: 1 }] });
    expect((await scoresReply("GET", stu, "leaderboard", "", ""))?.body).toEqual({ top: [] });
    expect((await scoresReply("GET", stu, "mistakes", "?account=STU-1&subject=Bio", ""))?.body).toEqual({ mistakes: [{ questionNumber: 3 }] });
    expect(calls.find((c) => c.fn === "getUnresolvedMistakes")?.args).toEqual(["STU-1", "Bio"]);
    expect((await scoresReply("GET", stu, "mistakes/chart", "?account=STU-1", ""))?.body).toEqual({ chart: { Bio: { c: 1 } } });
    expect((await scoresReply("GET", stu, "question-responses", "?account=STU-1&attemptId=A1", ""))?.body).toEqual({ responses: [{ q: 1 }] });
  });
  it("asks for the account and the attempt id", async () => {
    expect((await scoresReply("GET", stu, "progress", "", ""))?.status).toBe(400);
    expect((await scoresReply("GET", stu, "question-responses", "?account=STU-1", ""))?.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it("records an attempt under the signed-in person, whatever account the browser sent", async () => {
    const body = JSON.stringify({ accountId: "STU-999", accountName: "X", subject: "Biology", paperId: "p1", score: 5, totalQuestions: 10, mode: "test" });
    expect((await scoresReply("POST", stu, "attempts", "", body))?.body).toEqual({ attempt: { id: "A1" } });
    expect((calls[0].args[0] as { accountId: string }).accountId).toBe("STU-1");
  });
  it("lets Management record for another account", async () => {
    await scoresReply("POST", mgmt, "attempts", "", JSON.stringify({ accountId: "STU-7", subject: "S", paperId: "p", totalQuestions: 3, mode: "practice" }));
    expect((calls[0].args[0] as { accountId: string }).accountId).toBe("STU-7");
  });
  it("practice needs no score; test needs one; missing fields are a 400", async () => {
    expect((await scoresReply("POST", stu, "attempts", "", JSON.stringify({ subject: "S", paperId: "p", totalQuestions: 3, mode: "practice" })))?.status).toBe(200);
    expect((await scoresReply("POST", stu, "attempts", "", JSON.stringify({ subject: "S", paperId: "p", totalQuestions: 3, mode: "test" })))?.status).toBe(400);
    expect((await scoresReply("POST", stu, "attempts", "", JSON.stringify({ paperId: "p", totalQuestions: 3 })))?.status).toBe(400);
  });
  it("bad JSON is a 400, a bad value from the rules is a 400, a database fault is a 500", async () => {
    expect((await scoresReply("POST", stu, "attempts", "", "{nope"))?.status).toBe(400);
    expect((await scoresReply("POST", stu, "attempts", "", "null"))?.status).toBe(400);
    fail.next = new InvalidAttemptError("score must be an integer");
    expect((await scoresReply("POST", stu, "attempts", "", JSON.stringify({ subject: "S", paperId: "p", totalQuestions: 3, score: 9 })))?.status).toBe(400);
    fail.next = new Error("db down");
    const r = await scoresReply("GET", stu, "leaderboard", "", "");
    expect(r?.status).toBe(500);
    expect(r?.body).toEqual({ error: "db down" });
  });
  it("records mistakes under the signed-in person", async () => {
    const r = await scoresReply("POST", stu, "mistakes", "", JSON.stringify({ accountId: "STU-9", subject: "S", paperId: "p", results: [] }));
    expect(r?.body).toEqual({ ok: true });
    expect((calls[0].args[0] as { accountId: string }).accountId).toBe("STU-1");
    expect((await scoresReply("POST", stu, "mistakes", "", JSON.stringify({ paperId: "p" })))?.status).toBe(400);
  });

  it("lists self-marked papers and saves a teacher check for teachers and Management only, under the signed-in teacher's name", async () => {
    const tch = { userId: "TCH-1", userType: "Teacher" };
    expect(await scoresReply("GET", stu, "self-marked", "", "")).toMatchObject({ status: 403 });
    expect(await scoresReply("POST", stu, "teacher-check", "", JSON.stringify({ attemptId: "A1", rows: [] }))).toMatchObject({ status: 403 });
    expect(calls).toEqual([]);
    expect(await scoresReply("GET", tch, "self-marked", "", "")).toEqual({ status: 200, body: { items: [{ attemptId: "A1" }] } });
    expect(await scoresReply("POST", tch, "teacher-check", "", JSON.stringify({ attemptId: "A1", teacherName: "Someone Else", rows: [{ n: 1 }] }))).toEqual({ status: 200, body: { saved: 2 } });
    expect(calls.at(-1)).toEqual({ fn: "recordTeacherCheck", args: [{ fake: true }, { attemptId: "A1", teacherName: "Ms Teach", rows: [{ n: 1 }] }] });
  });
  it("a check the rules refuse is a 400", async () => {
    fail.next = new h.InvalidCheckError("no rows");
    expect(await scoresReply("POST", mgmt, "teacher-check", "", JSON.stringify({ attemptId: "A1", rows: [] }))).toMatchObject({ status: 400, body: { error: "no rows" } });
  });
});
