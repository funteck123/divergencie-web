import { NextResponse } from "next/server";
import { readDB } from "@/lib/db";
import { requireManagement, requireSession } from "@/lib/authz";
import { logAudit } from "@/lib/logging";
import { getAnnouncementReads, getAnnouncements, setAnnouncementReads, setAnnouncements } from "@/lib/mcqConfig";
import { addAnnouncement, AnnouncementError, markRead, removeAnnouncement, visibleTo } from "@/lib/announcements";

// TKT-0439: announcements, one broadcast every chosen person reads in their own portal.
// GET    -> Management: every announcement, as stored. Anyone else: the ones sent to them, newest first, each with `unread`.
// POST   -> Management only: { title, whatChanged, from?, to?, firstDate?, contact?, audience: { kind, values } }. The wording is built by lib/announcements.js, never typed free.
// PATCH  -> the signed-in person marks their own as read: { ids: [..] } or { ids: "all" }. Ignored while Management views as someone else.
// DELETE -> Management only: { announcementId }.

function fail(e) {
  if (e instanceof AnnouncementError) return NextResponse.json({ error: e.message }, { status: 400 });
  return NextResponse.json({ error: e.message || "Could not use announcements." }, { status: 500 });
}

async function mine(session) {
  const db = await readDB();
  const user = (db.users || []).find((u) => u.UserID === session.userId);
  if (!user) return { user: null, enrollments: [] };
  const enrollments = (db.enrollments || []).filter((e) => e.UserID === user.UserID);
  return { user, enrollments };
}

export async function GET(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  try {
    const all = await getAnnouncements();
    if (session.userType === "Management" && !session.impersonatorUserId) {
      return NextResponse.json({ announcements: [...all].sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt))).map((a) => ({ ...a, unread: false })) });
    }
    const { user, enrollments } = await mine(session);
    if (!user) return NextResponse.json({ announcements: [] });
    const reads = await getAnnouncementReads(user.UserID);
    return NextResponse.json({ announcements: visibleTo(all, user, enrollments, reads) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  const { session, error } = requireManagement(req);
  if (error) return error;
  try {
    const input = await req.json();
    const { list, announcement } = addAnnouncement(await getAnnouncements(), input, { by: session.userId });
    await setAnnouncements(list);
    await logAudit({ actorUserId: session.userId, action: "create", entityType: "Announcement", entityId: announcement.AnnouncementID, summary: `Sent announcement ${announcement.AnnouncementID}: ${announcement.Title}` });
    return NextResponse.json({ announcement });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  try {
    const { ids } = await req.json();
    if (ids !== "all" && !Array.isArray(ids)) return NextResponse.json({ error: "ids must be a list or \"all\"." }, { status: 400 });
    if (session.impersonatorUserId) return NextResponse.json({ ok: true, ignored: true });
    const { user, enrollments } = await mine(session);
    if (!user) return NextResponse.json({ ok: true });
    const visible = visibleTo(await getAnnouncements(), user, enrollments, []).map((a) => a.AnnouncementID);
    const next = markRead(await getAnnouncementReads(user.UserID), visible, ids);
    await setAnnouncementReads(user.UserID, next);
    return NextResponse.json({ ok: true, read: next.length });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  const { session, error } = requireManagement(req);
  if (error) return error;
  try {
    const { announcementId } = await req.json();
    const current = await getAnnouncements();
    const gone = current.find((a) => a.AnnouncementID === announcementId);
    await setAnnouncements(removeAnnouncement(current, String(announcementId || "")));
    await logAudit({ actorUserId: session.userId, action: "delete", entityType: "Announcement", entityId: announcementId, summary: `Removed announcement ${announcementId}: ${gone?.Title ?? ""}` });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
