import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { cleanChanges } from "@/lib/preferenceRules";
import { changePrefs, readPrefs } from "@/lib/preferences";

// A person's saved view choices (default views, saved groupings, quiz layout) follow the account to every device. Only your own; never while an admin is
// viewing as you (what they pick there is not yours). GET -> { prefs }. PUT { changes: { key: "text" | null } } -> { prefs }.
export async function GET(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  try {
    return NextResponse.json({ prefs: await readPrefs(session.userId) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ prefs: {} });
  }
}

export async function PUT(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  if (session.impersonatorUserId) return NextResponse.json({ error: "Not while viewing as someone else." }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const checked = cleanChanges(body?.changes);
  if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
  try {
    return NextResponse.json({ prefs: await changePrefs(session.userId, checked.changes) });
  } catch {
    return NextResponse.json({ error: "Could not save." }, { status: 502 });
  }
}
