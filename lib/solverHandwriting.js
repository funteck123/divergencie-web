import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { AnswerImageError, validateAnswerImage } from "./solverGrading.js";
import { mayReadSavedWork } from "./solverViewers.js";
import { HANDWRITING_BUCKET, ownsHandwritingPath, safePart } from "./solverHandwritingPaths.mjs";

// TKT-0563: keeps the picture of a handwritten answer, in a private bucket, so a finished attempt and a teacher can show it again.
// The path is built here from the signed-in account, never taken from the browser: <account>/<attempt>/<paper>__<question>__<hash>.png

let client = null;
const bucket = () => (client ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })).storage.from(HANDWRITING_BUCKET);

const bad = (error, status = 400) => ({ status, body: { error } });

/** POST body { image, paperId, questionNumber, attemptId?, accountId? } -> { status, body: { path } }. Only Management may save for another account. */
export async function saveHandwriting(session, body, store = bucket) {
  const { image, paperId, questionNumber, attemptId, accountId } = body ?? {};
  if (!paperId || !questionNumber) return bad("paperId and questionNumber are required.");
  let png;
  try { png = validateAnswerImage(image); } catch (e) { if (e instanceof AnswerImageError) return bad(e.message); throw e; }
  const account = session.userType === "Management" && accountId ? accountId : session.userId;
  const bytes = Buffer.from(png.imageB64, "base64");
  const hash = createHash("sha1").update(bytes).digest("hex").slice(0, 12);
  const path = `${safePart(account)}/${safePart(attemptId || "no-attempt")}/${safePart(paperId).slice(0, 150)}__${safePart(questionNumber).slice(0, 20)}__${hash}.png`;
  const { error } = await store().upload(path, bytes, { contentType: "image/png", upsert: true });
  if (error) return bad("The drawing could not be saved.", 502);
  return { status: 200, body: { path } };
}

/** The picture for a saved path. Read by the person who drew it, their parent, a teacher or Management (lib/solverViewers.js). */
export async function readHandwriting(session, path, store = bucket, loadUsers = undefined) {
  const account = typeof path === "string" ? path.split("/")[0] : "";
  if (!ownsHandwritingPath(account, path) || !(await mayReadSavedWork(session, account, loadUsers))) return bad("You cannot open this drawing.", 403);
  const { data, error } = await store().download(path);
  if (error || !data) return bad("That drawing was not found.", 404);
  return { status: 200, bytes: Buffer.from(await data.arrayBuffer()) };
}
