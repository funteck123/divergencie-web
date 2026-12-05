import { NextResponse } from "next/server";
import { requireManagement, requireSession } from "@/lib/authz";
import { readCollections } from "@/lib/db";
import { chaptersFor } from "@/lib/dcNotesChapters";
import { MANAGEMENT_ONLY, enrolledScopeKeys, mayView, scopeKey } from "@/lib/dcNotesScope";
import { NOTES_USER, getBoard, putAsset, readNotesIndex, saveBoard, writeNotesIndex } from "@/lib/whiteboard/wbStore";
import { MAX_BODY_BYTES, WB_ID, validBoard } from "@/lib/whiteboard/wbRules";

// TKT-0449: DC Notes. GET (any signed-in account that studies or teaches): the list, or ?id=<note> for one note as a board. POST (Management):
// ?asset=1&ext=jpg with the picture as the body stores one page picture; with a JSON body { title, subject, board } stores the note and lists it.
const NOT_FOR = ["TrialAcc", "TeacherInterviewAcc", "StaffInterviewAcc", "AmbassadorInterviewAcc"];

export async function GET(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  if (NOT_FOR.includes(session.userType)) return NextResponse.json({ error: "Not available for this account." }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  try {
    // Management sees everything; everyone else only the items of a subject they are enrolled in today (lib/dcNotesScope.js)
    let keys = null;
    if (session.userType !== "Management") {
      const db = await readCollections(["enrollments", "services"]);
      keys = enrolledScopeKeys(session.userId, db.enrollments, db.services);
    }
    const notes = (await readNotesIndex()).filter((n) => mayView(n, keys));
    // every syllabus chapter of the subjects this viewer may see, so the page can show the chapters that have no notes yet
    if (!id) return NextResponse.json({ notes, chapters: chaptersFor(keys) });
    if (!WB_ID.test(id)) return NextResponse.json({ error: "Bad note id." }, { status: 400 });
    if (!notes.some((n) => n.id === id)) return NextResponse.json({ error: "No such note." }, { status: 404 });
    const board = await getBoard(NOTES_USER, id);
    return board ? NextResponse.json(board) : NextResponse.json({ error: "No such note." }, { status: 404 });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 503 }); }
}

export async function POST(req) {
  const { error } = requireManagement(req);
  if (error) return error;
  const q = new URL(req.url).searchParams;
  try {
    if (q.get("asset")) {
      const ext = (q.get("ext") || "").toLowerCase();
      if (!["jpg", "jpeg", "png", "webp"].includes(ext)) return NextResponse.json({ error: "type not allowed" }, { status: 400 });
      const bytes = Buffer.from(await req.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_BODY_BYTES) return NextResponse.json({ error: "File too large. The limit is 4 MB." }, { status: 413 });
      return NextResponse.json({ id: await putAsset(NOTES_USER, ext, bytes) });
    }
    const text = await req.text();
    if (!text || text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large." }, { status: 413 });
    if (q.get("scope")) {
      // sets who may see items already listed: body { items: [{ id, course, subjectName }] }; course "management" means Management only
      let body;
      try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Not JSON." }, { status: 400 }); }
      const list = await readNotesIndex();
      let changed = 0;
      for (const it of Array.isArray(body?.items) ? body.items : []) {
        const entry = list.find((n) => n.id === it.id);
        if (!entry) continue;
        entry.scope = it.course === MANAGEMENT_ONLY ? MANAGEMENT_ONLY : scopeKey(it.course, it.subjectName);
        changed += 1;
      }
      await writeNotesIndex(list);
      return NextResponse.json({ ok: true, changed });
    }
    let body;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Not JSON." }, { status: 400 }); }
    const { title, subject, chapter, chapterNo, kind, course, subjectName, board } = body ?? {};
    if (!title || typeof title !== "string" || !board || !WB_ID.test(board.id ?? "") || !validBoard(board.id, board)) return NextResponse.json({ error: "title and a board are required." }, { status: 400 });
    await saveBoard(NOTES_USER, board.id, board, { force: true });
    const pages = Array.isArray(board.pages) ? board.pages.length : 1;
    const list = (await readNotesIndex()).filter((n) => n.id !== board.id);
    list.push({ id: board.id, title: title.slice(0, 160), subject: String(subject || "").slice(0, 80), chapter: String(chapter || "").slice(0, 120), kind: String(kind || "DC Notes").slice(0, 40), scope: course === MANAGEMENT_ONLY ? MANAGEMENT_ONLY : course && subjectName ? scopeKey(course, subjectName) : "", chapterNo: Number.isFinite(Number(chapterNo)) ? Number(chapterNo) : null, pages, updated: Date.now() });
    list.sort((a, b) => a.subject.localeCompare(b.subject) || (a.chapterNo ?? 999) - (b.chapterNo ?? 999) || a.title.localeCompare(b.title));
    await writeNotesIndex(list);
    return NextResponse.json({ ok: true, id: board.id, pages });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 503 }); }
}
