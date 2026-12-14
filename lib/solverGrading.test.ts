import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { createBundleStore, createGrader, findAnswer, finalizeStructuredGrade, gradeTopical, gradingConfig, parseModelJson, structuredPayload, websiteGradeReply, websiteStructuredReply, websiteYearlyReply, validateAnswerImage, AnswerImageError, GradingConfigError } from "./solverGrading.js";
import { STRUCTURED_QUESTION_GRADING_SYSTEM_PROMPT, HANDWRITING_ADDENDUM } from "./solverGradingPrompt.js";

const ENV = { GEMINI_API_KEY_PRIMARY: "k1", GEMINI_API_KEY_SECONDARY: "k2", GEMINI_MODEL_POOL: "m-a,m-b,gemini-3.5-flash-lite", OPENROUTER_API_KEY: "or" };
const GOOD = { studentAnswerVerbatim: "x", lineFeedback: [], markBreakdown: [{ markLabel: "M1", awarded: true, evidence: "x", whatWasNeeded: "" }], fullMarkAnswer: "f", marksAwarded: 1, remark: "ok" };
const input = { imageB64: "AAAA", mimeType: "image/webp", marks: 2, studentAnswer: "x" };
const geminiOk = (obj: unknown = GOOD) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }) });
const geminiErr = (status: number) => ({ ok: false, status, json: async () => ({ error: { message: `fail ${status}` } }) });
const orOk = (text: string) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) });
/** A fake fetch: handler gets (url, key) and returns a reply; the calls are recorded in order. */
function fake(handler: (url: string, key: string, n: number) => unknown) {
  const calls: { url: string; key: string }[] = [];
  const fn = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
    const key = init.headers["x-goog-api-key"] || "";
    calls.push({ url, key });
    return handler(url, key, calls.length) as Response;
  });
  return { fn, calls };
}
const model = (url: string) => /models\/([^:]+):/.exec(url)?.[1];
const mk = (f: ReturnType<typeof fake>, env = ENV) => { let t = 1_000_000; return { g: createGrader({ env, fetchImpl: f.fn as never, now: () => t, sleep: async () => {} }), tick: (ms: number) => { t += ms; } }; };

describe("config and pool", () => {
  it("builds keys x models and dedupes identical keys", () => {
    const c = gradingConfig({ ...ENV, GEMINI_API_KEY: "k1" });
    expect(c.endpoints.map((e: { id: string }) => e.id)).toEqual(["primary:m-a", "primary:m-b", "primary:gemini-3.5-flash-lite", "secondary:m-a", "secondary:m-b", "secondary:gemini-3.5-flash-lite"]);
  });
  it("defaults to the PC model pool and OpenRouter model", () => {
    const c = gradingConfig({ GEMINI_API_KEY_PRIMARY: "k" });
    expect(c.modelPool[0]).toBe("gemini-3.5-flash");
    expect(c.modelPool).toHaveLength(7);
    expect(c.openrouterModel).toBe("qwen/qwen3.8-27b:free");
    expect(c.maxTokens).toBe(4500);
  });
  it("uses OPENROUTER_MODEL and OPENROUTER_MAX_TOKENS when set", () => {
    const c = gradingConfig({ OPENROUTER_MODEL: "x/y:free", OPENROUTER_MAX_TOKENS: "900" });
    expect([c.openrouterModel, c.maxTokens, c.endpoints.length]).toEqual(["x/y:free", 900, 0]);
  });
  it("ships the PC prompt word for word", () => {
    const src = fs.readFileSync(new URL("../prototypes/mcq-digitizer/server.mjs", import.meta.url), "utf8");
    const a = src.indexOf("const STRUCTURED_QUESTION_GRADING_SYSTEM_PROMPT = `");
    const start = src.indexOf("`", a) + 1;
    const raw = src.slice(start, src.indexOf("`;", start));
    expect(STRUCTURED_QUESTION_GRADING_SYSTEM_PROMPT).toBe(new Function(`return \`${raw}\``)());
  });
});

describe("ordering and fallbacks", () => {
  it("tries the first model on every key before the next model, and rotates keys between calls", async () => {
    const f = fake((u) => geminiOk());
    const { g } = mk(f);
    await g.gradeImage(input);
    await g.gradeImage(input);
    expect(f.calls.map((c) => `${c.key}:${model(c.url)}`)).toEqual(["k1:m-a", "k2:m-a"]);
  });
  it("a 429 puts that endpoint on a 3 minute cooldown and moves on without retrying it", async () => {
    const f = fake((u, k) => (k === "k1" && model(u) === "m-a" ? geminiErr(429) : geminiOk()));
    const { g, tick } = mk(f);
    await g.gradeImage(input); // k1:m-a 429, then k2:m-a
    expect(f.calls.map((c) => `${c.key}:${model(c.url)}`)).toEqual(["k1:m-a", "k2:m-a"]);
    expect(g.healthReport().endpoints["primary:m-a"].cooldownRemainingSec).toBe(180);
    f.calls.length = 0;
    await g.gradeImage(input); // cursor moved: k2 first is fine; k1:m-a must stay skipped
    await g.gradeImage(input);
    expect(f.calls.some((c) => c.key === "k1" && model(c.url) === "m-a")).toBe(false);
    tick(181_000);
    expect(g.healthReport().endpoints["primary:m-a"].cooldownRemainingSec).toBe(0);
  });
  it("a 503 is retried once on the same endpoint", async () => {
    const f = fake((u, k, n) => (n === 1 ? geminiErr(503) : geminiOk()));
    const { g } = mk(f);
    const r = await g.gradeImage(input);
    expect(r.marksAwarded).toBe(1);
    expect(f.calls.map((c) => `${c.key}:${model(c.url)}`)).toEqual(["k1:m-a", "k1:m-a"]);
  });
  it("a second 503 moves to the next endpoint; other errors move on at once", async () => {
    const f = fake((u, k, n) => (n <= 2 ? geminiErr(503) : n === 3 ? geminiErr(500) : geminiOk()));
    const { g } = mk(f);
    await g.gradeImage(input);
    expect(f.calls.map((c) => `${c.key}:${model(c.url)}`)).toEqual(["k1:m-a", "k1:m-a", "k2:m-a", "k1:m-b"]);
  });
  it("a reply that is not JSON counts as a failure of that endpoint", async () => {
    const f = fake((u, k, n) => (n === 1 ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }) } : geminiOk()));
    const { g } = mk(f);
    expect((await g.gradeImage(input)).marksAwarded).toBe(1);
    expect(g.healthReport().endpoints["primary:m-a"]).toMatchObject({ ok: 0, fail: 1 });
  });
  it("flags a lite model's answer lowConfidence", async () => {
    const f = fake((u) => (model(u) === "gemini-3.5-flash-lite" ? geminiOk() : geminiErr(500)));
    const { g } = mk(f);
    expect((await g.gradeImage(input)).lowConfidence).toBe(true);
  });
  it("falls back to OpenRouter after every Gemini endpoint fails, reading a fenced reply, and sends no paid model", async () => {
    const f = fake((u) => (u.includes("openrouter") ? orOk("```json\n" + JSON.stringify(GOOD) + "\n```") : geminiErr(500)));
    const { g } = mk(f);
    const r = await g.gradeImage(input);
    expect(r.marksAwarded).toBe(1);
    const or = f.fn.mock.calls.find((c) => String(c[0]).includes("openrouter"))!;
    const sent = JSON.parse((or[1] as unknown as { body: string }).body);
    expect(sent.model).toMatch(/:free$/);
    expect(sent.temperature).toBe(0);
  });
  it("retries OpenRouter up to 3 times, then the lite model is the last resort (lowConfidence)", async () => {
    let geminiCalls = 0;
    const f = fake((u) => {
      if (u.includes("openrouter")) return orOk("no braces");
      geminiCalls++;
      return geminiCalls <= 6 ? geminiErr(500) : geminiOk(); // 6 pool endpoints fail, the last-resort call works
    });
    const { g } = mk(f);
    const r = await g.gradeImage(input);
    expect(f.calls.filter((c) => c.url.includes("openrouter"))).toHaveLength(3);
    expect(r.lowConfidence).toBe(true);
  });
  it("throws the last error when everything fails", async () => {
    const f = fake((u) => (u.includes("openrouter") ? geminiErr(500) : geminiErr(500)));
    const { g } = mk(f);
    await expect(g.gradeImage(input)).rejects.toThrow(/\(500\)/);
  });
  it("says so when no provider is configured", async () => {
    const { g } = mk(fake(() => geminiOk()), {} as never);
    await expect(g.gradeImage(input)).rejects.toBeInstanceOf(GradingConfigError);
  });
  it("counts successes and failures per endpoint", async () => {
    const f = fake((u, k, n) => (n === 1 ? geminiErr(500) : geminiOk()));
    const { g } = mk(f);
    await g.gradeImage(input);
    const h = g.healthReport().endpoints;
    expect(h["primary:m-a"]).toMatchObject({ ok: 0, fail: 1 });
    expect(h["secondary:m-a"]).toMatchObject({ ok: 1, fail: 0 });
  });
});

describe("parse and finalize", () => {
  it("parses a fenced or wrapped reply and refuses text with no object", () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseModelJson('Here: {"a":2} thanks')).toEqual({ a: 2 });
    expect(() => parseModelJson("nothing")).toThrow(/not valid JSON/);
    expect(() => parseModelJson("{broken")).toThrow();
  });
  it("clamps marks to 0..total and fills every field", () => {
    expect(finalizeStructuredGrade({ marksAwarded: 9 }, 3, "ans")).toMatchObject({ marksAwarded: 3, marksAvailable: 3, ungradable: false, studentAnswerVerbatim: "ans", lineFeedback: [], markBreakdown: [], fullMarkAnswer: "", remark: "" });
    expect(finalizeStructuredGrade({ marksAwarded: -4 }, 3, "").marksAwarded).toBe(0);
    expect(finalizeStructuredGrade({ marksAwarded: "x" }, 3, "").studentAnswerVerbatim).toBe("(left blank)");
  });
  it("cleans lines, marks and the style checklist, and keeps lowConfidence", () => {
    const r = finalizeStructuredGrade({ marksAwarded: 1, lineFeedback: [{ step: "s", correct: 1 }, null], markBreakdown: [{ markLabel: "A1", awarded: true }], styleChecklist: [{ device: "simile", present: true }, { present: true }], lowConfidence: true }, 2, "a");
    expect(r.lineFeedback).toEqual([{ step: "s", correct: true, mistake: "", correctAlternative: "" }, { step: "", correct: false, mistake: "", correctAlternative: "" }]);
    expect(r.markBreakdown[0]).toEqual({ markLabel: "A1", awarded: true, evidence: "", whatWasNeeded: "" });
    expect(r.styleChecklist).toEqual([{ device: "simile", present: true, evidence: "" }]);
    expect(r.lowConfidence).toBe(true);
  });
  it("leaves out styleChecklist and lowConfidence when absent", () => {
    const r = finalizeStructuredGrade({ marksAwarded: 1 }, 2, "a");
    expect("styleChecklist" in r).toBe(false);
    expect("lowConfidence" in r).toBe(false);
  });
});

const PIC = "data:image/webp;base64,QUJD";
const BUNDLE = { qpId: "QP1", msId: "MS1", questions: [{ questionNumber: "1", image: PIC }], answers: [{ questionNumber: "1", image: PIC, marks: 3 }, { questionNumber: "2", image: PIC, marks: 0 }, { questionNumber: "3", image: "junk", marks: 2 }, { questionNumber: "4", marks: 2 }] };
const hfFetch = (map: Record<string, unknown>, seen: { url: string; auth: string }[] = []) => vi.fn(async (url: string, init: { headers: { Authorization: string } }) => {
  seen.push({ url, auth: init.headers.Authorization });
  const key = url.split("/resolve/main/")[1];
  return key in map ? { ok: true, status: 200, json: async () => map[key] } : { ok: false, status: 404, json: async () => ({}) };
});
const INDEX = { papers: { QP1: { msId: "MS1" } } };
// TKT-0455 step 3: yearly bundles (made by scripts/ops/yearly_bundles_to_hf.py): "grading" holds the final marks per question and the index of its mark scheme picture.
const YINDEX = { papers: { YB: { fileKey: "YB" }, YM: { fileKey: "YM" } } };
const YBUNDLE = { kind: "structured", paperId: "YB", questions: [{ questionNumber: "1", image: PIC, w: 10, h: 10 }], answers: [{ questionNumber: "1", image: PIC, w: 10, h: 10 }], grading: { "1": { marks: 3, rubric: 0, taskText: "Write an email to Sam.", guidance: "EXTRA STYLE GUIDANCE X" }, "2": { marks: 0, rubric: 0 } } };
const YMCQ = { kind: "mcq", paperId: "YM", questions: [{ questionNumber: "1", optionLetters: ["A", "B", "C", "D"], correctAnswer: "B", image: PIC, w: 10, h: 10 }], unmatchedAnswerKey: [], ambiguousAnswerKey: [] };

describe("bundle store", () => {
  it("refuses to read without HF_READ_TOKEN, with a clear message", async () => {
    const s = createBundleStore({ env: {}, fetchImpl: hfFetch({}) as never });
    await expect(s.loadBundle("QP1")).rejects.toThrow(/HF_READ_TOKEN is not set/);
    await expect(s.has("QP1", "MS1")).rejects.toBeInstanceOf(GradingConfigError);
  });
  it("sends the token, finds a paper by qpId and msId, and caches the bundle", async () => {
    const seen: { url: string; auth: string }[] = [];
    const s = createBundleStore({ env: { HF_READ_TOKEN: "tok" }, fetchImpl: hfFetch({ "structured/index.json": INDEX, "structured/QP1.json": BUNDLE }, seen) as never });
    expect(await s.has("QP1", "MS1")).toBe(true);
    expect(await s.has("QP1", "OTHER")).toBe(false);
    expect(await s.has("NOPE", "MS1")).toBe(false);
    await s.loadBundle("QP1");
    await s.loadBundle("QP1");
    expect(seen.map((x) => x.url.split("/resolve/main/")[1])).toEqual(["structured/index.json", "structured/QP1.json"]);
    expect(seen.every((x) => x.auth === "Bearer tok")).toBe(true);
  });
  it("refuses an id that could change the path", async () => {
    const s = createBundleStore({ env: { HF_READ_TOKEN: "t" }, fetchImpl: hfFetch({}) as never });
    expect(await s.has("../x", "MS1")).toBe(false);
    await expect(s.loadBundle("../x")).rejects.toThrow(/Invalid paper id/);
  });
  it("keeps only the last 20 bundles, dropping the least recently used", async () => {
    const map: Record<string, unknown> = {};
    for (let i = 0; i < 22; i++) map[`structured/P${i}.json`] = { qpId: `P${i}` };
    const fn = hfFetch(map);
    const s = createBundleStore({ env: { HF_READ_TOKEN: "t" }, fetchImpl: fn as never });
    for (let i = 0; i < 22; i++) await s.loadBundle(`P${i}`);
    expect(s.size()).toBe(20);
    const before = fn.mock.calls.length;
    await s.loadBundle("P21");
    expect(fn.mock.calls.length).toBe(before); // newest still cached
    await s.loadBundle("P0");
    expect(fn.mock.calls.length).toBe(before + 1); // oldest was dropped
  });
  it("refreshes the index after ten minutes", async () => {
    let t = 0;
    const fn = hfFetch({ "structured/index.json": INDEX });
    const s = createBundleStore({ env: { HF_READ_TOKEN: "t" }, fetchImpl: fn as never, now: () => t });
    await s.has("QP1", "MS1"); t = 5 * 60_000; await s.has("QP1", "MS1");
    expect(fn).toHaveBeenCalledTimes(1);
    t = 11 * 60_000; await s.has("QP1", "MS1");
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe("findAnswer and ungradable", () => {
  it("returns the picture and marks", () => {
    expect(findAnswer(BUNDLE, "MS1", "1")).toEqual({ marks: 3, mimeType: "image/webp", imageB64: "QUJD" });
  });
  it("is ungradable with no marks, no such question, a wrong ms, a missing or unreadable picture", () => {
    for (const [ms, q] of [["MS1", "2"], ["MS1", "9"], ["WRONG", "1"], ["MS1", "3"], ["MS1", "4"]]) expect(findAnswer(BUNDLE, ms, q)).toMatchObject({ ungradable: true, reason: expect.any(String) });
  });
  it("builds the structured payload from a bundle", () => {
    const p = structuredPayload(BUNDLE);
    expect(p.questions).toEqual([{ questionNumber: "1", image: PIC }]);
    expect(p.answers).toEqual([{ questionNumber: "1", image: PIC }, { questionNumber: "2", image: PIC }, { questionNumber: "3", image: "junk" }]); // the PC's shape: no marks field
  });
});

describe("gradeTopical and websiteGradeReply", () => {
  const deps = (handler: (u: string) => unknown) => {
    const f = fake((u) => handler(u));
    const { g } = mk(f);
    const store = createBundleStore({ env: { HF_READ_TOKEN: "t" }, fetchImpl: hfFetch({ "structured/index.json": INDEX, "structured/QP1.json": BUNDLE, "structured/yearly/index.json": YINDEX, "structured/yearly/YB.json": YBUNDLE, "structured/yearly/YM.json": YMCQ }) as never });
    return { grader: g, store, f };
  };
  const ask = (o: object) => JSON.stringify({ qpId: "QP1", msId: "MS1", questionNumber: "1", studentAnswer: "my work", ...o });
  it("grades and clamps the model's marks to the scheme total", async () => {
    const d = deps(() => geminiOk({ ...GOOD, marksAwarded: 99 }));
    const r = await gradeTopical({ qpId: "QP1", msId: "MS1", questionNumber: "1", studentAnswer: "a" }, d);
    expect(r).toMatchObject({ marksAwarded: 3, marksAvailable: 3 });
  });
  it("does not call a model for an ungradable question", async () => {
    const d = deps(() => geminiOk());
    expect(await websiteGradeReply(ask({ questionNumber: "2" }), d)).toEqual({ status: 200, body: expect.objectContaining({ ungradable: true }) });
    expect(d.f.fn).not.toHaveBeenCalled();
  });
  it("answers with the finished grade and no jobId, even when async is asked", async () => {
    const d = deps(() => geminiOk());
    const r = await websiteGradeReply(ask({ async: true }), d);
    expect(r?.status).toBe(200);
    expect(r?.body).toMatchObject({ marksAwarded: 1, marksAvailable: 3 });
    expect(r?.body).not.toHaveProperty("jobId");
  });
  it("grades a yearly paper from its bundle: the mark total and mark scheme picture come from the bundle; no marks means ungradable", async () => {
    const d = deps(() => geminiOk());
    expect((await websiteGradeReply(JSON.stringify({ paperId: "YB", questionNumber: "1", studentAnswer: "x" }), d))?.body).toMatchObject({ marksAvailable: 3 });
    expect((await websiteGradeReply(JSON.stringify({ paperId: "YB", questionNumber: "2", studentAnswer: "x" }), d))?.body).toMatchObject({ ungradable: true });
    expect((await websiteGradeReply(JSON.stringify({ paperId: "YM", questionNumber: "1", studentAnswer: "x" }), d))?.body).toMatchObject({ ungradable: true });
  });
  it("gives the model the printed task text of a yearly question, as the PC does", async () => {
    const d = deps(() => geminiOk());
    await websiteGradeReply(JSON.stringify({ paperId: "YB", questionNumber: "1", studentAnswer: "x" }), d);
    expect(JSON.stringify(d.f.fn.mock.calls[0])).toContain("THE TASK BEING MARKED");
    expect(JSON.stringify(d.f.fn.mock.calls[0])).toContain("Write an email to Sam.");
    expect(JSON.stringify(d.f.fn.mock.calls[0])).toContain("EXTRA STYLE GUIDANCE X"); // the PC's per-question-type marking hints travel in the bundle
  });
  it("loads a yearly paper from its bundle in the PC's own shape (no sizes), and leaves a paper with no bundle to the PC", async () => {
    const d = deps(() => geminiOk());
    expect((await websiteYearlyReply(JSON.stringify({ paperId: "YB" }), d))?.body).toEqual({ questions: [{ questionNumber: "1", image: PIC }], answers: [{ questionNumber: "1", image: PIC }] });
    expect((await websiteYearlyReply(JSON.stringify({ paperId: "YM" }), d))?.body).toEqual({ questions: [{ questionNumber: "1", optionLetters: ["A", "B", "C", "D"], correctAnswer: "B", image: PIC }], unmatchedAnswerKey: [], ambiguousAnswerKey: [] });
    expect(await websiteYearlyReply(JSON.stringify({ paperId: "NOPE" }), d)).toBeNull();
    expect(await websiteYearlyReply("not json", d)).toBeNull();
  });
  it("leaves the PC to answer yearly papers that have no bundle, unknown papers, bad bodies and an unreadable dataset", async () => {
    const d = deps(() => geminiOk());
    expect(await websiteGradeReply(ask({ paperId: "Y1" }), d)).toBeNull();
    expect(await websiteGradeReply(ask({ qpId: "UNKNOWN" }), d)).toBeNull();
    expect(await websiteGradeReply(ask({ msId: "OTHER" }), d)).toBeNull();
    expect(await websiteGradeReply("not json", d)).toBeNull();
    expect(await websiteGradeReply(JSON.stringify({ qpId: "QP1", msId: "MS1" }), d)).toBeNull();
    const noToken = { ...d, store: createBundleStore({ env: {}, fetchImpl: hfFetch({}) as never }) };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await websiteGradeReply(ask({}), noToken)).toBeNull();
    expect(spy.mock.calls[0][0]).toMatch(/HF_READ_TOKEN/);
  });
  it("reports a grading failure as a 500 with the error text", async () => {
    const d = deps((u) => geminiErr(500));
    const r = await websiteGradeReply(ask({}), d);
    expect(r?.status).toBe(500);
    expect(r?.body).toEqual({ error: expect.stringMatching(/500/) });
  });
  it("sends the student's answer and the mark scheme picture to the model, and nothing else about the person", async () => {
    const d = deps(() => geminiOk());
    await websiteGradeReply(ask({ studentAnswer: "ZZZ" }), d);
    const body = JSON.parse((d.f.fn.mock.calls[0][1] as unknown as { body: string }).body);
    const parts = body.contents[0].parts;
    expect(parts[0].text).toContain("total marks available: 3");
    expect(parts[1].inline_data).toEqual({ mime_type: "image/webp", data: "QUJD" });
    expect(parts[2].text).toContain("ZZZ");
    expect(body.generationConfig.temperature).toBe(0);
  });
});

describe("websiteStructuredReply (loading a topical paper)", () => {
  const mkStore = (map: Record<string, unknown>, env: Record<string, string> = { HF_READ_TOKEN: "t" }) => ({ store: createBundleStore({ env, fetchImpl: hfFetch(map) as never }) });
  const ask = (o: object = {}) => JSON.stringify({ qpId: "QP1", msId: "MS1", ...o });
  it("answers with the PC's payload from the bundle", async () => {
    const r = await websiteStructuredReply(ask(), mkStore({ "structured/index.json": INDEX, "structured/QP1.json": BUNDLE }) as never);
    expect(r).toEqual({ status: 200, body: structuredPayload(BUNDLE), stream: false });
  });
  it("marks a payload over 4 MB to be streamed", async () => {
    const big = { ...BUNDLE, questions: [{ questionNumber: "1", image: "data:image/webp;base64," + "A".repeat(5 * 1024 * 1024) }] };
    const r = await websiteStructuredReply(ask(), mkStore({ "structured/index.json": INDEX, "structured/QP1.json": big }) as never);
    expect(r?.stream).toBe(true);
  });
  it("leaves the PC to answer yearly papers, unknown pairs, bad bodies, empty bundles, a wrong ms and an unreadable dataset", async () => {
    const ok = mkStore({ "structured/index.json": INDEX, "structured/QP1.json": BUNDLE }) as never;
    expect(await websiteStructuredReply(ask({ paperId: "Y" }), ok)).toBeNull();
    expect(await websiteStructuredReply(ask({ qpId: "NOPE" }), ok)).toBeNull();
    expect(await websiteStructuredReply(ask({ msId: "OTHER" }), ok)).toBeNull();
    expect(await websiteStructuredReply("nope", ok)).toBeNull();
    expect(await websiteStructuredReply(JSON.stringify({ qpId: "QP1" }), ok)).toBeNull();
    expect(await websiteStructuredReply(ask(), mkStore({ "structured/index.json": INDEX, "structured/QP1.json": { ...BUNDLE, questions: [] } }) as never)).toBeNull();
    expect(await websiteStructuredReply(ask(), mkStore({ "structured/index.json": INDEX, "structured/QP1.json": { ...BUNDLE, msId: "X" } }) as never)).toBeNull();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await websiteStructuredReply(ask(), mkStore({ "structured/index.json": INDEX }) as never)).toBeNull(); // bundle 404
    expect(await websiteStructuredReply(ask(), mkStore({}, {}) as never)).toBeNull(); // no token
    expect(spy.mock.calls.map((c) => String(c[0])).some((m) => /HF_READ_TOKEN/.test(m))).toBe(true);
  });
});

// ---- TKT-0563: handwritten answers ----
const PNG_BYTES = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("fake png body")]);
const PNG_URI = "data:image/png;base64," + PNG_BYTES.toString("base64");

describe("validateAnswerImage", () => {
  it("accepts a PNG data address", () => {
    expect(validateAnswerImage(PNG_URI)).toEqual({ mimeType: "image/png", imageB64: PNG_BYTES.toString("base64") });
  });
  it("refuses other types, bad signatures, garbage and oversize pictures", () => {
    for (const bad of ["data:image/jpeg;base64,AAAA", "data:image/png;base64,AAAAAAAAAAAA", "data:image/png;base64,", "https://x/y.png", "", null, "data:image/png;base64,@@@@"]) {
      expect(() => validateAnswerImage(bad)).toThrow(AnswerImageError);
    }
    const big = "data:image/png;base64," + Buffer.concat([PNG_BYTES, Buffer.alloc(1.6 * 1024 * 1024)]).toString("base64");
    expect(() => validateAnswerImage(big)).toThrow(/too large/);
  });
});

describe("handwritten answers", () => {
  const BETTER = { ...GOOD, betterAnswer: "better working", studentAnswerVerbatim: "I read: 4 m" };
  const withImg = { ...input, answerImage: { mimeType: "image/png", imageB64: PNG_BYTES.toString("base64") } };
  it("sends the picture as a second image after the mark scheme, with the addendum and the better-answer schema, to Gemini", async () => {
    const f = fake(() => geminiOk(BETTER));
    const { g } = mk(f);
    const r = await g.gradeImage({ ...withImg, studentAnswer: "typed bit" });
    expect(r.betterAnswer).toBe("better working");
    const body = JSON.parse((f.fn.mock.calls[0][1] as unknown as { body: string }).body);
    expect(body.systemInstruction.parts[0].text.endsWith(HANDWRITING_ADDENDUM)).toBe(true);
    expect(body.systemInstruction.parts[0].text.startsWith(STRUCTURED_QUESTION_GRADING_SYSTEM_PROMPT)).toBe(true);
    expect(body.generationConfig.responseSchema.properties.betterAnswer).toEqual({ type: "string" });
    const imgs = body.contents[0].parts.filter((p: { inline_data?: unknown }) => p.inline_data);
    expect(imgs.map((p: { inline_data: { mime_type: string } }) => p.inline_data.mime_type)).toEqual(["image/webp", "image/png"]);
    expect(JSON.stringify(body.contents[0].parts)).toContain("typed bit");
  });
  it("a typed answer is untouched: no addendum, no better-answer schema, one picture", async () => {
    const f = fake(() => geminiOk());
    const { g } = mk(f);
    await g.gradeImage(input);
    const body = JSON.parse((f.fn.mock.calls[0][1] as unknown as { body: string }).body);
    expect(body.systemInstruction.parts[0].text).toBe(STRUCTURED_QUESTION_GRADING_SYSTEM_PROMPT);
    expect(body.generationConfig.responseSchema.properties.betterAnswer).toBeUndefined();
    expect(body.contents[0].parts.filter((p: { inline_data?: unknown }) => p.inline_data)).toHaveLength(1);
  });
  it("never uses a lite model for handwriting, even as the last resort", async () => {
    const f = fake((u) => (u.includes("openrouter") ? geminiErr(500) : geminiErr(500)));
    const { g } = mk(f);
    await expect(g.gradeImage(withImg)).rejects.toThrow(/handwriting could not be read/);
    expect(f.calls.filter((c) => model(c.url) === "gemini-3.5-flash-lite")).toHaveLength(0);
  });
  it("sends the picture to OpenRouter as a second image_url when Gemini fails", async () => {
    const f = fake((u) => (u.includes("openrouter") ? orOk(JSON.stringify(BETTER)) : geminiErr(500)));
    const { g } = mk(f);
    const r = await g.gradeImage(withImg);
    expect(r.marksAwarded).toBe(1);
    const or = f.fn.mock.calls.find((c) => String(c[0]).includes("openrouter"))!;
    const sent = JSON.parse((or[1] as unknown as { body: string }).body);
    expect(sent.messages[0].content.endsWith(HANDWRITING_ADDENDUM)).toBe(true);
    expect(sent.messages[1].content.filter((p: { type: string }) => p.type === "image_url")).toHaveLength(2);
  });
  it("finalize keeps betterAnswer only when it is text", () => {
    expect(finalizeStructuredGrade({ marksAwarded: 1, betterAnswer: "x" }, 2, "a").betterAnswer).toBe("x");
    expect("betterAnswer" in finalizeStructuredGrade({ marksAwarded: 1, betterAnswer: "  " }, 2, "a")).toBe(false);
    expect("betterAnswer" in finalizeStructuredGrade({ marksAwarded: 1 }, 2, "a")).toBe(false);
  });
  const deps = (handler: (u: string) => unknown) => {
    const f = fake((u) => handler(u));
    const { g } = mk(f);
    return { grader: g, store: createBundleStore({ env: { HF_READ_TOKEN: "t" }, fetchImpl: hfFetch({ "structured/index.json": INDEX, "structured/QP1.json": BUNDLE, "structured/yearly/index.json": YINDEX }) as never }), f };
  };
  const ask = (o: object = {}) => JSON.stringify({ qpId: "QP1", msId: "MS1", questionNumber: "1", studentAnswer: "", studentAnswerImage: PNG_URI, ...o });
  it("route rule: grades a handwritten answer, returns the transcript and the better answer", async () => {
    const d = deps(() => geminiOk(BETTER));
    const r = await websiteGradeReply(ask(), d);
    expect(r?.status).toBe(200);
    expect(r?.body).toMatchObject({ marksAwarded: 1, studentAnswerVerbatim: "I read: 4 m", betterAnswer: "better working" });
  });
  it("route rule: a handwritten answer is never left to the PC", async () => {
    const d = deps(() => geminiOk(BETTER));
    expect((await websiteGradeReply(ask({ paperId: "Y1" }), d))?.status).toBe(422);
    expect((await websiteGradeReply(ask({ qpId: "UNKNOWN" }), d))?.status).toBe(422);
    expect((await websiteGradeReply(ask({ studentAnswerImage: "data:image/png;base64,AAAA" }), d))?.status).toBe(400);
    const noToken = { ...d, store: createBundleStore({ env: {}, fetchImpl: hfFetch({}) as never }) };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await websiteGradeReply(ask(), noToken))?.status).toBe(503);
    expect(spy).toHaveBeenCalled();
    expect(d.f.fn).not.toHaveBeenCalled();
  });
  it("route rule: a typed answer for a paper that is not on the website still goes to the PC", async () => {
    expect(await websiteGradeReply(ask({ studentAnswerImage: undefined, qpId: "UNKNOWN" }), deps(() => geminiOk()))).toBeNull();
  });
});
