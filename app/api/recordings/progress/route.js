import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { readDB } from "@/lib/db";
import { visibleRecordings } from "@/lib/recordings";
import { readProgress, setWatched } from "@/lib/recordingProgress";

// TKT-0467: a person reads and changes only their OWN watched list; the account is the signed-in one, never one named by the browser.

export async function GET(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  try { return NextResponse.json({ watched: await readProgress(session.userId) }); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 503 }); }
}

export async function POST(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  const body = await req.json().catch(() => null);
  const id = String(body?.id || "");
  if (!/^[A-Za-z0-9_-]{11}$/.test(id) || typeof body?.watched !== "boolean") return NextResponse.json({ error: "id and watched are required." }, { status: 400 });
  // An admin looking through a student's account must not fill in the student's progress.
  if (session.impersonatorUserId) return NextResponse.json({ saved: false, reason: "impersonating" });
  if (!visibleRecordings(await readDB(), session).some((r) => r.RecordingID === id)) return NextResponse.json({ error: "That recording is not part of your courses." }, { status: 403 });
  try { return NextResponse.json({ saved: true, watched: await setWatched(session.userId, id, body.watched) }); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 503 }); }
}
