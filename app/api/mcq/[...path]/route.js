import { NextResponse, after } from "next/server";
import { requireSession } from "@/lib/authz";
import { readDB, readCollections } from "@/lib/db";
import { getMcqExtractionUrl } from "@/lib/mcqConfig";
import { SCORE_PATHS, scoresReply } from "@/lib/solverScores";
import { FROM_CACHE, forcedCache, liveFailed, savedCopies } from "@/lib/solverSavedProxy";
import { boardKeyOf, levelAllows, levelsFor, mergeLevels, subjectKeyOf } from "@/lib/solverLevels";
import { PAPER_LISTS, libraryHas, paperAsked, paperList } from "@/lib/solverYearlyAccess";
import { searchLocal } from "@/lib/solverSearch";
import { cloudQuestionImage } from "@/lib/solverImages";
import { topicalPdf } from "@/lib/solverTopicalPdf";
import { refusedPassThrough } from "@/lib/solverViewers";
import { CLOUD_FILE_ROUTES, fileStore } from "@/lib/solverFiles";
import { getSharedGrading, websiteGradeReply, websiteStructuredReply, websiteYearlyReply } from "@/lib/solverGrading";
import { subjectMeta } from "@/lib/solverGradingMeta";
import { DC_BOARD, DC_SUBJECT, isDcId, loadDcPaper, withDcLibrary } from "@/lib/dcPapers";

// TKT-0455: the website grades topical answers itself (one AI call can take a minute), so the function may run up to five minutes.
export const runtime = "nodejs";
export const maxDuration = 300;

// Server-to-server proxy to the mcq-digitizer extraction service
// (prototypes/mcq-digitizer/server.mjs), which stays on its own always-on
// machine per the "Option B" migration decision -- see
// planning/mcq-digitizer-integration-plan.md. Students never see or need
// the Cloudflare tunnel URL directly; the browser only ever talks to this
// same-origin route, keyed by their real session instead of a URL param.
//
// SCOPING NOTE: the lists (question library, notes and yearly papers, solved papers, search) are narrowed to the person's courses, and the notes, yearly
// and solved papers are also checked when opened by id (TKT-0463). Worksheets opened by qpId (fetch-and-digitize, pdf, digitize) and attempts, progress and
// leaderboard are still plain pass-throughs: someone who already knows a worksheet id could fetch it.
//
// TKT-0231: this used to key off Service.Board, which is literally the
// string "Cambridge" on every real Service -- the upstream library's own
// board keys are "IGCSE"/"A Levels", so "cambridge physics" never matched
// "igcse physics" under any normalization, and the filter silently
// returned an EMPTY library for every non-Management student regardless
// of real enrollment. Service.Course already holds "IGCSE"/"A-Level",
// matching the library's naming almost exactly -- BOARD_ALIASES below
// covers the one real gap (plural "A Levels"). SUBJECT_ALIASES covers the
// one confirmed subject-name mismatch (ICT). Both confirmed against the
// real live library (GET /api/mcq/library as Management) and real live
// Service records, not assumed.
// 24 Nov 2026: "AS Level" and "A2 Level" courses belong under the same library board as "A-Level", and "Mathematics: Pure 1" files under "Mathematics" (lib/solverLevels.js).
function subjectMatchKey(course, subjectName) {
  return `${boardKeyOf(course)} ${subjectKeyOf(subjectName)}`;
}

// TKT-0233: enrolledSubjectKeys() never checked enrollment dates at all --
// an ENDED enrollment kept showing its subject forever. Confirmed live and
// currently reproducible: a real Teacher (TCH-0002) whose enrollment ended
// 2026-09-01 still saw that subject 3 days later. Day-level (today must
// fall within [StartDate, EndDate]), not lib/billing.js's
// isEnrollmentActiveForMonth -- that's month-granularity for billing's own
// coarser needs (an enrollment ending on the 1st of a month still counts
// as active for that whole month there), which would have been too
// lenient for "should this show up right now."
function isEnrollmentActiveToday(enrollment) {
  const today = new Date().toISOString().slice(0, 10);
  if (enrollment.StartDate && enrollment.StartDate > today) return false;
  if (enrollment.EndDate && enrollment.EndDate < today) return false;
  return true;
}

// TKT-0502/0503 (owner, 4 Dec 2026, "make it faster"): the three things every Question Solver call waited on, now remembered for a short time per server instance.
// The service address (a database read), the same JSON answers from the service for everyone (library lists, search), and only the two tables the subject check needs.
const MEMO_ON = !process.env.VITEST; // the unit tests change the service address and its answers between cases
const MEMO_MS = 60_000;
let urlMemo = null;
async function memoExtractionUrl() {
  if (MEMO_ON && urlMemo && Date.now() - urlMemo.at < MEMO_MS) return urlMemo.url;
  const url = await getMcqExtractionUrl();
  urlMemo = { url, at: Date.now() };
  return url;
}
const JSON_CACHEABLE = new Set(["library", "search", "subject-meta", "yearly-library", "solved-library", "paper-titles"]);
const JSON_MEMO_MS = 120_000;
const jsonMemo = new Map(); // "url|path?query" -> { at, body }
async function enrolledSubjectKeys(userId) {
  const db = await readCollections(["enrollments", "services"]);
  const activeServiceIds = new Set(
    (db.enrollments || []).filter((e) => e.UserID === userId && isEnrollmentActiveToday(e)).map((e) => e.ServiceID)
  );
  // subject key -> the paper levels the person may see ("as", "a2" or "all"); a Map answers .has(key) like the Set it replaced.
  const keys = new Map();
  for (const service of db.services || []) {
    if (!activeServiceIds.has(service.ServiceID)) continue;
    if (service.Course && service.SubjectName) {
      const key = subjectMatchKey(service.Course, service.SubjectName);
      keys.set(key, mergeLevels(keys.get(key), levelsFor(service.Course)));
    }
  }
  return keys;
}

function filterLibraryByEnrollment(library, allowedKeys) {
  const filtered = {};
  for (const [board, subjects] of Object.entries(library)) {
    for (const [subject] of Object.entries(subjects)) {
      const key = subjectMatchKey(board, subject);
      if (!allowedKeys.has(key)) continue;
      const levels = allowedKeys.get(key);
      const components = Object.fromEntries(Object.entries(subjects[subject] || {}).filter(([component]) => levelAllows(levels, component, subject)));
      if (Object.keys(components).length === 0) continue;
      filtered[board] = filtered[board] || {};
      filtered[board][subject] = components;
    }
  }
  return filtered;
}

/** TKT-0463: the reply that refuses a notes, yearly or solved paper outside the person's courses, or null when they may open it. */
async function paperRefusal(session, extractionUrl, asked) {
  if (!asked || session.userType === "Management") return null;
  if (!asked.id) return NextResponse.json({ error: "Which paper?" }, { status: 400 });
  try {
    const allowed = await enrolledSubjectKeys(session.userId);
    // TKT-0455: the cloud copy of the list first (it needs no PC); the PC's list only when the cloud has none
    const list = (await fileStore.list(asked.list)) ?? (await paperList(extractionUrl, asked.list));
    if (libraryHas(filterLibraryByEnrollment(list, allowed), asked.id)) return null;
  } catch {
    return NextResponse.json({ error: "The Question Solver is busy right now. Try again in a minute." }, { status: 503 }); // cannot check, so do not open
  }
  return NextResponse.json({ error: "This paper is not part of your courses." }, { status: 403 });
}

// TKT-0455: past-paper and solved-paper lists and files from the private dataset (lib/solverFiles.js), narrowed by the same enrollment rule. null = ask the PC.
async function cloudPapers(req, session, subPath) {
  const search = new URL(req.url).search;
  const mine = async (list) => (session.userType === "Management" ? list : filterLibraryByEnrollment(list, await enrolledSubjectKeys(session.userId)));
  if (PAPER_LISTS.includes(subPath)) {
    const list = await fileStore.list(subPath);
    return list ? NextResponse.json(await mine(list)) : null;
  }
  if (!CLOUD_FILE_ROUTES.has(subPath)) return null;
  const asked = paperAsked(subPath, search);
  const list = asked?.id ? await fileStore.list(asked.list) : null;
  if (!list || !libraryHas(list, asked.id)) return null;
  if (!libraryHas(await mine(list), asked.id)) return NextResponse.json({ error: "This paper is not part of your courses." }, { status: 403 });
  const path = await fileStore.fileFor(subPath, asked.id, new URLSearchParams(search).get("kind"));
  const file = path ? await fileStore.open(path, subPath === "yearly-audio" ? req.headers.get("range") : null) : null;
  if (!file) return null;
  if (file.url) return new NextResponse(null, { status: 302, headers: { Location: file.url, "Cache-Control": "private, no-store" } });
  const headers = { "Content-Type": subPath === "yearly-audio" ? "audio/mpeg" : "application/pdf", "Cache-Control": "private, no-store" };
  for (const h of ["content-length", "content-range", "accept-ranges"]) if (file.res.headers.get(h) && !file.res.headers.get("content-encoding")) headers[h] = file.res.headers.get(h);
  return new NextResponse(file.res.body, { status: file.res.status, headers });
}

// TKT-0445: only a teacher or Management may list self-marked papers and save a check.
const isChecker = (session) => session.userType === "Teacher" || session.userType === "Management";

// 25 Nov 2026: a DC practice paper opens for Management and for anyone enrolled in IGCSE Mathematics, with the extraction service on or off.
async function dcPaperReply(session, id) {
  if (session.userType !== "Management" && !(await enrolledSubjectKeys(session.userId)).has(subjectMatchKey(DC_BOARD, DC_SUBJECT))) {
    return NextResponse.json({ error: "This practice paper is for students enrolled in IGCSE Mathematics." }, { status: 403 });
  }
  const paper = await loadDcPaper(id);
  return paper ? NextResponse.json(paper) : NextResponse.json({ error: "Unknown DC paper." }, { status: 404 });
}

// TKT-0455 step 2: the saved copy is now the normal answer, not an outage fallback, so it carries none of the "offline copy" markers that make the page warn the student.
const normalCopy = ({ fromCache, savedCopy, ...rest }) => rest; // eslint-disable-line no-unused-vars

// TKT-0455: the picker is answered from the saved list, so it is refreshed here, after the reply, whenever the PC is on (at most every 6 hours per server).
let libraryAskedAt = 0;
async function refreshSavedLibrary() {
  if (Date.now() - libraryAskedAt < 6 * 60 * 60_000) return;
  libraryAskedAt = Date.now();
  try {
    const url = await memoExtractionUrl();
    if (!url) return;
    const res = await fetch(`${url}/api/library`, { signal: AbortSignal.timeout(20_000) });
    if (res.ok) await saved.remember(await res.json());
  } catch { /* the PC is off: the saved list stays as it is */ }
}
const later = (job) => { try { after(job); } catch { /* no request scope (tests): nothing to schedule */ } };

// TKT-0420: saved copies answer only when the live service cannot (lib/solverSavedProxy.js).
const saved = savedCopies({ enrolledSubjectKeys, filterLibraryByEnrollment, subjectMatchKey });

// TKT-0237: a student keeps only the hits of the subjects and levels they are enrolled in, then the best 30 (the same rule for both sources of hits).
async function narrowSearch(session, hits) {
  const allowedKeys = session.userType === "Management" ? null : await enrolledSubjectKeys(session.userId);
  const results = hits.filter((r) => !allowedKeys || (allowedKeys.has(subjectMatchKey(r.board, r.subject)) && levelAllows(allowedKeys.get(subjectMatchKey(r.board, r.subject)), r.component, r.subject)));
  return { total: results.length, results: results.slice(0, 30) };
}

export async function GET(req, { params }) {
  const { session, error } = requireSession(req);
  if (error) return error;

  // TKT-0455: attempts, progress, mistakes and the leaderboard come from the database, not through the PC service.
  {
    const mine = await scoresReply("GET", session, (await params).path.join("/"), new URL(req.url).search, "");
    if (mine) return NextResponse.json(mine.body, { status: mine.status });
  }

  // TKT-0455 phase 2: question search answered by the website from its own copy of the question text; the PC service is asked only when there is none.
  if ((await params).path.join("/") === "search") {
    const q = new URL(req.url).searchParams;
    const found = await searchLocal(q.get("q"), { board: q.get("board"), subject: q.get("subject") }).catch(() => null);
    if (found) return NextResponse.json(await narrowSearch(session, found.results));
  }

  // TKT-0455: the subject list is a fixed table, so the website answers it without the PC.
  if ((await params).path.join("/") === "subject-meta") return NextResponse.json(subjectMeta());

  // TKT-0455: how the website's own grader is doing (per server instance). ?source=pc asks the PC service instead.
  if ((await params).path.join("/") === "grading-health" && new URL(req.url).searchParams.get("source") !== "pc") {
    return NextResponse.json(getSharedGrading().grader.healthReport());
  }

  {
    const cloud = await cloudPapers(req, session, (await params).path.join("/"));
    if (cloud) return cloud;
  }

  // TKT-0455: a worksheet's QP or MS PDF comes from the dataset; a file not copied there yet: the PC answers below
  if ((await params).path.join("/") === "pdf") {
    const found = await topicalPdf(new URL(req.url).search).catch(() => null);
    if (found) return new NextResponse(found.body, { headers: found.headers });
  }

  // TKT-0455 step 2: the paper picker comes from the saved full list (the PC refreshes it whenever it is on and new worksheets are synced), so it needs no PC
  if ((await params).path.join("/") === "library") {
    const list = await saved.library(session).catch(() => null);
    if (list) { later(refreshSavedLibrary); return NextResponse.json(withDcLibrary(list), FROM_CACHE); }
  }

  // TKT-0455 step 2: a question or mark scheme picture comes from the cloud copies (topical bundle, saved worksheet); the PC is asked only for papers not there
  if ((await params).path.join("/") === "question-image") {
    const q = new URL(req.url).searchParams;
    const found = await cloudQuestionImage({ paperId: q.get("paperId"), questionNumber: q.get("questionNumber"), kind: q.get("kind") === "ms" ? "ms" : "qp" }).catch(() => null);
    if (found) return NextResponse.json(found);
  }

  // TKT-0455 step 2: Mistakes Mode opens a worksheet by its id from the saved copy, so it needs no PC
  if ((await params).path.join("/") === "paper") {
    const id = new URL(req.url).searchParams.get("qpId");
    if (isDcId(id)) return dcPaperReply(session, id);
    const copy = id ? await saved.paper(session, JSON.stringify({ qpId: id })).catch(() => null) : null;
    if (copy) return NextResponse.json(normalCopy(copy), FROM_CACHE);
  }

  const extractionUrl = await memoExtractionUrl();
  if (!extractionUrl) {
    return NextResponse.json({ error: "MCQ extraction service URL not configured yet." }, { status: 503 });
  }

  const { path } = await params;
  const subPath = path.join("/");
  if (refusedPassThrough(subPath)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (subPath === "self-marked" && !isChecker(session)) return NextResponse.json({ error: "Teachers and Management only." }, { status: 403 });
  const search = new URL(req.url).search;
  const refused = await paperRefusal(session, extractionUrl, paperAsked(subPath, search));
  if (refused) return refused;
  const savedLibrary = async () => (subPath === "library" ? saved.library(session).catch(() => null) : null);
  // 25 Nov 2026: DC's own practice papers are served here, not by the extraction service (lib/dcPapers).
  if (subPath === "paper" && isDcId(new URL(req.url).searchParams.get("qpId"))) return dcPaperReply(session, new URL(req.url).searchParams.get("qpId"));
  if (forcedCache(req, session) && subPath === "library") {
    const s = await savedLibrary();
    if (s) return NextResponse.json(withDcLibrary(s), FROM_CACHE);
  }

  // TKT-0265: an <audio> element seeks/resumes with Range requests, so the
  // audio route must forward Range upstream and pass the 206 headers back.
  const isAudio = subPath === "yearly-audio";
  const upstreamHeaders = {};
  if (isAudio && req.headers.get("range")) upstreamHeaders.Range = req.headers.get("range");

  const memoKey = `${extractionUrl}|${subPath}${search}`;
  const memoHit = MEMO_ON && JSON_CACHEABLE.has(subPath) ? jsonMemo.get(memoKey) : null;
  const fromMemo = memoHit && Date.now() - memoHit.at < JSON_MEMO_MS ? { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => structuredClone(memoHit.body) } : null;
  let upstream;
  try {
    // 26 Nov 2026 (outage): no limit here meant a stalled service held every request for the whole 90 seconds of the function, so nothing showed and the saved copies were never
    // tried. Every JSON call now gives up in 25 seconds (a question picture 40, the library 10); PDFs and audio are streams and keep no limit.
    const streams = isAudio || subPath === "pdf" || subPath === "yearly-pdf" || subPath === "solved-pdf";
    upstream = fromMemo ?? await fetch(`${extractionUrl}/api/${subPath}${search}`, isAudio ? { headers: upstreamHeaders } : subPath === "library" ? { signal: AbortSignal.timeout(10_000) } : streams ? undefined : { signal: AbortSignal.timeout(subPath === "question-image" ? 40_000 : 25_000) });
  } catch (e) {
    const s = await savedLibrary();
    if (s) return NextResponse.json(withDcLibrary(s), FROM_CACHE);
    if (e?.name === "TimeoutError") return NextResponse.json({ error: "The Question Solver is busy right now. Try again in a minute." }, { status: 503 });
    // The whole reason this URL needs re-configuring after every restart
    // is that the tunnel is unstable -- an unreachable tunnel must not
    // surface as an unhandled exception/raw 500.
    return NextResponse.json({ error: `Extraction service unreachable: ${e.message}` }, { status: 503 });
  }

  // TKT-0245: "View QP PDF" / "View MS PDF" streams a raw PDF, not JSON --
  // every other proxied GET response is parsed as JSON below, which would
  // corrupt binary PDF bytes trying to round-trip them through JSON.parse.
  // TKT-0251: "yearly-pdf" (a real yearly Examiner Report, served straight
  // from the local archive) needs the exact same binary passthrough.
  if (subPath === "pdf" || subPath === "yearly-pdf" || subPath === "solved-pdf") {
    if (!upstream.ok) {
      const errBody = await upstream.json().catch(() => ({ error: `Upstream returned ${upstream.status}.` }));
      return NextResponse.json(errBody, { status: upstream.status });
    }
    // The viewer shows "3.2 MB of 18.7 MB" while it downloads, so pass the size on when it is the size of the bytes we send (not of a compressed copy).
    const size = upstream.headers.get("content-encoding") ? null : upstream.headers.get("content-length");
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/pdf",
        "Content-Disposition": upstream.headers.get("content-disposition") || "attachment",
        ...(size ? { "Content-Length": size } : {}),
      },
    });
  }

  if (isAudio) {
    if (upstream.status !== 200 && upstream.status !== 206) {
      const errBody = await upstream.json().catch(() => ({ error: `Upstream returned ${upstream.status}.` }));
      return NextResponse.json(errBody, { status: upstream.status });
    }
    const headers = { "Content-Type": upstream.headers.get("content-type") || "audio/mpeg", "Accept-Ranges": "bytes" };
    for (const h of ["content-length", "content-range"]) {
      if (upstream.headers.get(h)) headers[h] = upstream.headers.get(h);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  }

  const body = await upstream.json().catch(() => null);
  const s = liveFailed({ threw: false, status: upstream.status, jsonOk: body !== null }) ? await savedLibrary() : null;
  if (!fromMemo && upstream.ok && body !== null && JSON_CACHEABLE.has(subPath)) { jsonMemo.set(memoKey, { at: Date.now(), body }); if (jsonMemo.size > 200) jsonMemo.delete(jsonMemo.keys().next().value); }
  if (s) return NextResponse.json(withDcLibrary(s), FROM_CACHE);
  if (body === null) {
    return NextResponse.json({ error: `Question Solver did not answer properly (it may be restarting or busy; upstream status ${upstream.status}). Wait a minute and try again.` }, { status: 502 });
  }

  if (subPath === "library" && upstream.ok) {
    // Management sees the full, unfiltered library -- everyone else only
    // sees subjects they're actually enrolled in.
    await saved.remember(body); // TKT-0546: kept for the next outage
    const marked = await saved.mark(body); // TKT-0420: papers with a saved copy carry cached: true
    if (session.userType !== "Management") {
      const allowedKeys = await enrolledSubjectKeys(session.userId);
      return NextResponse.json(withDcLibrary(filterLibraryByEnrollment(marked, allowedKeys)));
    }
    return NextResponse.json(withDcLibrary(marked));
  }

  // TKT-0463: the notes, yearly-paper and solved-paper lists are narrowed the same way as the question library.
  if (PAPER_LISTS.includes(subPath) && upstream.ok && session.userType !== "Management") {
    return NextResponse.json(filterLibraryByEnrollment(body, await enrolledSubjectKeys(session.userId)));
  }

  // TKT-0237: question search. The service returns its best 200 hits across every subject; a student keeps only enrolled subjects, then the best 30.
  if (subPath === "search" && upstream.ok && Array.isArray(body.results)) {
    return NextResponse.json(await narrowSearch(session, body.results));
  }

  return NextResponse.json(body, { status: upstream.status });
}

/** A reply over 4.5 MB must be streamed on Vercel: send the JSON text in 256 KB pieces. */
function streamJson(value) {
  const text = JSON.stringify(value);
  const enc = new TextEncoder();
  let at = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (at >= text.length) return controller.close();
      controller.enqueue(enc.encode(text.slice(at, at + 262144)));
      at += 262144;
    },
  }), { headers: { "Content-Type": "application/json" } });
}

export async function POST(req, { params }) {
  const { session, error } = requireSession(req);
  if (error) return error;

  {
    const scorePath = (await params).path.join("/");
    const mine = await scoresReply("POST", session, scorePath, "", SCORE_PATHS.POST.has(scorePath) ? await req.clone().text() : "");
    if (mine) return NextResponse.json(mine.body, { status: mine.status });
  }

  // TKT-0455: a topical paper that is in the picture dataset is graded here, so grading works with the PC off. Anything else goes to the PC below.
  if ((await params).path.join("/") === "grade-structured-question") {
    const mine = await websiteGradeReply(await req.clone().text());
    if (mine) return NextResponse.json(mine.body, { status: mine.status });
  }

  // TKT-0455: loading a topical paper (question and mark scheme pictures) from the picture dataset, same reply as the PC. Not in the dataset: the PC answers below.
  if ((await params).path.join("/") === "digitize-structured") {
    const mine = await websiteStructuredReply(await req.clone().text());
    if (mine) return mine.stream ? streamJson(mine.body) : NextResponse.json(mine.body, { status: mine.status });
  }

  // TKT-0455 step 3: a yearly paper opens from its bundle (same enrollment check as the PC path); no bundle yet: the PC answers below.
  if ((await params).path.join("/") === "yearly-digitize") {
    const text = await req.clone().text();
    const refused = await paperRefusal(session, null, paperAsked("yearly-digitize", "", text));
    if (refused) return refused;
    const mine = await websiteYearlyReply(text);
    if (mine) return mine.stream ? streamJson(mine.body) : NextResponse.json(mine.body, { status: mine.status });
  }

  // TKT-0455 step 2: a worksheet that has a saved copy opens from it first (the same enrollment check applies), so the PC is not asked at all
  if ((await params).path.join("/") === "fetch-and-digitize") {
    const text = await req.clone().text();
    let id = null;
    try { id = JSON.parse(text)?.qpId; } catch { /* not JSON: the PC path below says so */ }
    if (isDcId(id)) return dcPaperReply(session, id);
    const copy = await saved.paper(session, text).catch(() => null);
    if (copy) return NextResponse.json(normalCopy(copy), FROM_CACHE);
  }

  const extractionUrl = await getMcqExtractionUrl();
  if (!extractionUrl) {
    return NextResponse.json({ error: "MCQ extraction service URL not configured yet." }, { status: 503 });
  }

  const { path } = await params;
  const subPath = path.join("/");
  if (refusedPassThrough(subPath)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let bodyText = await req.text();
  // TKT-0445: a teacher's check of self-marked papers. The name on the check is the signed-in teacher's, never one sent by the browser.
  if (subPath === "teacher-check") {
    if (!isChecker(session)) return NextResponse.json({ error: "Teachers and Management only." }, { status: 403 });
    let sent = {};
    try { sent = JSON.parse(bodyText); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    const me = (await readDB()).users?.find((u) => u.UserID === session.userId);
    bodyText = JSON.stringify({ attemptId: sent.attemptId, rows: sent.rows, teacherName: me?.Name || session.userId });
  }
  if (subPath === "fetch-and-digitize") {
    let asked = null;
    try { asked = JSON.parse(bodyText)?.qpId; } catch { /* not JSON: the service will say so */ }
    if (isDcId(asked)) return dcPaperReply(session, asked);
  }
  const refused = await paperRefusal(session, extractionUrl, paperAsked(subPath, "", bodyText));
  if (refused) return refused;
  const savedPaper = async () => (subPath === "fetch-and-digitize" ? saved.paper(session, bodyText).catch(() => null) : null);
  if (forcedCache(req, session)) {
    const s = await savedPaper();
    if (s) return NextResponse.json(s, FROM_CACHE);
  }

  let upstream;
  // 26 Nov 2026: a worksheet that has a saved copy opens from it after 12 seconds if the live service has not answered, instead of waiting out the full 90.
  const early = new AbortController();
  let earlySaved = null;
  const earlyTimer = subPath === "fetch-and-digitize" ? setTimeout(async () => { const s = await savedPaper(); if (s) { earlySaved = s; early.abort(); } }, 12_000) : null;
  try {
    upstream = await fetch(`${extractionUrl}/api/${subPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyText,
      signal: AbortSignal.any([early.signal, AbortSignal.timeout(subPath === "fetch-and-digitize" || subPath === "digitize" ? 90_000 : 30_000)]), // 26 Nov 2026: see the GET above
    });
    clearTimeout(earlyTimer);
  } catch (e) {
    clearTimeout(earlyTimer);
    if (earlySaved) return NextResponse.json(earlySaved, FROM_CACHE);
    const s = await savedPaper();
    if (s) return NextResponse.json(s, FROM_CACHE);
    if (e?.name === "TimeoutError") return NextResponse.json({ error: "The Question Solver is busy right now. Try again in a minute." }, { status: 503 });
    return NextResponse.json({ error: `Extraction service unreachable: ${e.message}` }, { status: 503 });
  }
  const body = await upstream.json().catch(() => null);
  const s = liveFailed({ threw: false, status: upstream.status, jsonOk: body !== null }) ? await savedPaper() : null;
  if (s) return NextResponse.json(s, FROM_CACHE);
  if (body === null) {
    return NextResponse.json({ error: `Question Solver did not answer properly (it may be restarting or busy; upstream status ${upstream.status}). Wait a minute and try again.` }, { status: 502 });
  }
  return NextResponse.json(body, { status: upstream.status });
}
