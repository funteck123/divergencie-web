import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { scopedAccount, topicCompleteBody, upstreamTarget } from "@/lib/syllabusProxy";
import { listSyllabi, syllabusStore } from "@/lib/syllabusStore";
import { ProgressUnavailableError, getAllProgress, getLeaderboard, getProgressForAccount, markTopicCompleted, unmarkTopicCompleted } from "@/lib/syllabusProgress";

// The Syllabus Viewer for the new UI, answered by the website itself: text and pictures from the private dataset, ticked topics from Supabase. No PC needed.
// The session decides whose progress is read or written (see lib/syllabusProxy.js).

const notFound = (what = "Not found.") => NextResponse.json({ error: what }, { status: 404 });
const unavailable = () => NextResponse.json({ error: "The syllabus store did not answer. Wait a minute and try again." }, { status: 503 });
const failed = (e) => NextResponse.json({ error: e.message }, { status: e instanceof ProgressUnavailableError ? 503 : 500 });

export async function GET(req, { params }) {
  const { session, error } = requireSession(req);
  if (error) return error;
  const { path } = await params;
  if (!upstreamTarget(path)) return notFound();
  const [kind, name, ...more] = path;
  try {
    if (kind === "images") {
      if (!name) return notFound();
      const res = await syllabusStore.image(path.slice(1));
      if (!res.ok) return NextResponse.json({ error: "Image not found." }, { status: res.status === 404 ? 404 : 502 });
      return new NextResponse(res.body, { status: 200, headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400" } });
    }
    if (more.length) return notFound();
    if (kind === "syllabi") {
      if (!name) {
        const all = await syllabusStore.subjects();
        return all ? NextResponse.json(listSyllabi(all)) : unavailable();
      }
      const found = await syllabusStore.syllabus(name);
      if (found === null) return unavailable();
      return found ? NextResponse.json(found) : notFound("No such syllabus.");
    }
    if (kind === "leaderboard" && !name) return NextResponse.json(await getLeaderboard());
    if (kind === "progress" && name === "all") return NextResponse.json({ completions: await getAllProgress() });
    if (kind === "progress" && !name) return NextResponse.json({ completions: await getProgressForAccount(scopedAccount(session, new URL(req.url).searchParams.get("account"))) });
    return notFound();
  } catch (e) {
    return failed(e);
  }
}

export async function POST(req, { params }) {
  const { session, error } = requireSession(req);
  if (error) return error;
  const { path } = await params;
  if (path.length !== 1 || path[0] !== "topic-complete") return notFound();
  const body = topicCompleteBody(session, await req.json().catch(() => null));
  if (!body) return NextResponse.json({ error: "subject and nodeKey are required." }, { status: 400 });
  try {
    if (body.completed) await markTopicCompleted(body);
    else await unmarkTopicCompleted(body);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failed(e);
  }
}
