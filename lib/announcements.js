// TKT-0439: announcements. One fixed message format (same sections, same order, same greeting and sign-off), an audience
// rule, and read marks. The greeting is always "Dear all,"; who it is for is stated in "Who is affected". Pure functions over plain arrays, so the rules are testable without a database.
export const ANNOUNCEMENT_LIMITS = { title: 120, text: 1500, short: 120, contact: 160, count: 300, people: 200 };
export const AUDIENCE_KINDS = ["all", "roles", "batches", "services", "people"];
export const ROLES = ["Student", "Teacher", "Staff", "Parent", "Ambassador", "Trial", "Interview"];
export const NOT_APPLICABLE = "Not applicable";
export const DEFAULT_CONTACT = "the DivergenCIE office";

export class AnnouncementError extends Error {}

const clean = (v) => String(v ?? "").replace(/\r\n/g, "\n").trim();

/** Checks one announcement's fields. Throws AnnouncementError with a message fit to show the user. */
export function cleanAnnouncementInput(input) {
  const title = clean(input?.title);
  const whatChanged = clean(input?.whatChanged);
  if (!title) throw new AnnouncementError("Give the announcement a title.");
  if (!whatChanged) throw new AnnouncementError("Say what changed.");
  if (title.length > ANNOUNCEMENT_LIMITS.title) throw new AnnouncementError(`The title can be at most ${ANNOUNCEMENT_LIMITS.title} characters.`);
  if (whatChanged.length > ANNOUNCEMENT_LIMITS.text) throw new AnnouncementError(`"What changed" can be at most ${ANNOUNCEMENT_LIMITS.text} characters.`);
  const out = { title, whatChanged };
  for (const [key, label, max] of [["from", "From", ANNOUNCEMENT_LIMITS.short], ["to", "To", ANNOUNCEMENT_LIMITS.short], ["firstDate", "First affected date", ANNOUNCEMENT_LIMITS.short], ["contact", "Contact", ANNOUNCEMENT_LIMITS.contact]]) {
    const v = clean(input?.[key]);
    if (v.length > max) throw new AnnouncementError(`"${label}" can be at most ${max} characters.`);
    out[key] = v;
  }
  out.audience = cleanAudience(input?.audience);
  return out;
}

export function cleanAudience(a) {
  const kind = a?.kind ?? "all";
  if (!AUDIENCE_KINDS.includes(kind)) throw new AnnouncementError("Choose who the announcement is for.");
  if (kind === "all") return { kind, values: [] };
  const values = [...new Set((Array.isArray(a?.values) ? a.values : []).map((v) => clean(v)).filter(Boolean))];
  if (values.length === 0) throw new AnnouncementError("Choose at least one person or group for the announcement.");
  if (values.length > ANNOUNCEMENT_LIMITS.people) throw new AnnouncementError(`An announcement can name at most ${ANNOUNCEMENT_LIMITS.people} entries.`);
  if (kind === "roles" && values.some((v) => !ROLES.includes(v))) throw new AnnouncementError("Unknown role in the audience.");
  return { kind, values };
}

/** How the audience reads in the greeting and in "Who is affected": "everyone", "Student and Teacher accounts", "batch B14" ... */
export function audienceLabel(a) {
  const list = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  switch (a?.kind) {
    case "roles": return `${list(a.values)} accounts`;
    case "batches": return `${a.values.length === 1 ? "batch" : "batches"} ${list(a.values)}`;
    case "services": return `${a.values.length === 1 ? "service" : "services"} ${list(a.values)}`;
    case "people": return a.values.length === 1 ? "one named person" : `${a.values.length} named people`;
    default: return "everyone";
  }
}

/** The fixed format. Every section is always printed, in this order; an empty one reads "Not applicable". */
export function renderAnnouncement(x) {
  const v = (s) => (s && s.trim() ? s.trim() : NOT_APPLICABLE);
  const who = audienceLabel(x.audience);
  return [
    "Dear all,",
    "",
    x.title,
    "",
    `What changed: ${x.whatChanged}`,
    `From: ${v(x.from)}`,
    `To: ${v(x.to)}`,
    `First affected date: ${v(x.firstDate)}`,
    `Who is affected: ${who}`,
    `Contact: ${v(x.contact) === NOT_APPLICABLE ? DEFAULT_CONTACT : x.contact.trim()}`,
    "",
    "Regards,",
    "DivergenCIE",
  ].join("\n");
}

/** Next id after the highest existing one: ANN-0001, ANN-0002 ... Ids are never reused after a delete. */
export function nextAnnouncementId(list) {
  const max = list.reduce((m, a) => Math.max(m, Number(String(a.AnnouncementID || "").replace(/\D/g, "")) || 0), 0);
  return `ANN-${String(max + 1).padStart(4, "0")}`;
}

export function addAnnouncement(list, input, { by = "", now = new Date().toISOString() } = {}) {
  const f = cleanAnnouncementInput(input);
  if (list.length >= ANNOUNCEMENT_LIMITS.count) throw new AnnouncementError(`There can be at most ${ANNOUNCEMENT_LIMITS.count} announcements. Remove an old one first.`);
  const announcement = { AnnouncementID: nextAnnouncementId(list), Title: f.title, WhatChanged: f.whatChanged, From: f.from, To: f.to, FirstDate: f.firstDate, Contact: f.contact, Audience: f.audience, CreatedAt: now, CreatedBy: by };
  announcement.Body = renderAnnouncement(f);
  return { list: [...list, announcement], announcement };
}

export function removeAnnouncement(list, id) {
  if (!list.some((a) => a.AnnouncementID === id)) throw new AnnouncementError("Announcement not found.");
  return list.filter((a) => a.AnnouncementID !== id);
}

/** Does this audience include this person? `user` needs UserID, UserType, Batch; `enrollments` is the person's own enrollment rows. */
export function matchesAudience(audience, user, enrollments = []) {
  const a = audience ?? { kind: "all", values: [] };
  switch (a.kind) {
    case "all": return true;
    case "roles": return a.values.includes(user.UserType);
    case "batches": return !!user.Batch && a.values.includes(user.Batch);
    case "services": return enrollments.some((e) => a.values.includes(e.ServiceID));
    case "people": return a.values.includes(user.UserID);
    default: return false;
  }
}

/** Newest first, with an `unread` flag from the person's read marks. */
export function visibleTo(list, user, enrollments, readIds) {
  const read = new Set(readIds ?? []);
  return list
    .filter((a) => matchesAudience(a.Audience, user, enrollments))
    .sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)) || b.AnnouncementID.localeCompare(a.AnnouncementID))
    .map((a) => ({ ...a, unread: !read.has(a.AnnouncementID) }));
}

/** New read list: only ids that exist, no repeats. `ids` of "all" marks every announcement the person can see. */
export function markRead(currentReadIds, visibleIds, ids) {
  const allowed = new Set(visibleIds);
  const want = ids === "all" ? visibleIds : (Array.isArray(ids) ? ids : []).filter((i) => allowed.has(i));
  return [...new Set([...(currentReadIds ?? []), ...want])];
}
