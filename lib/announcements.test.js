import test from "node:test";
import assert from "node:assert/strict";
import { addAnnouncement, AnnouncementError, audienceLabel, cleanAnnouncementInput, markRead, matchesAudience, nextAnnouncementId, removeAnnouncement, renderAnnouncement, visibleTo } from "./announcements.js";

const ICT = { title: "ICT B14 weekend classes move one hour later", whatChanged: "The weekend classes start one hour later.", from: "Sat and Sun 21:30 IST", to: "Sat and Sun 22:30 IST", firstDate: "Sat 28 Nov 2026", audience: { kind: "batches", values: ["B14"] } };

test("the format always has the same sections in the same order", () => {
  const lines = renderAnnouncement(cleanAnnouncementInput(ICT)).split("\n");
  const heads = lines.filter((l) => /^(Dear|What changed|From|To|First affected date|Who is affected|Contact|Regards|DivergenCIE)/.test(l)).map((l) => l.split(/[:,]/)[0]);
  assert.deepEqual(heads, ["Dear all", "What changed", "From", "To", "First affected date", "Who is affected", "Contact", "Regards", "DivergenCIE"]);
});
test("an empty optional section reads Not applicable and the contact falls back to the office", () => {
  const t = renderAnnouncement(cleanAnnouncementInput({ title: "Holiday", whatChanged: "No class on Friday.", audience: { kind: "all" } }));
  assert.match(t, /From: Not applicable/);
  assert.match(t, /First affected date: Not applicable/);
  assert.match(t, /Contact: the DivergenCIE office/);
  assert.match(t, /^Dear all,/);
  assert.match(t, /Who is affected: everyone/);
});
test("a title and a what-changed text are required, with limits", () => {
  assert.throws(() => cleanAnnouncementInput({ whatChanged: "x" }), AnnouncementError);
  assert.throws(() => cleanAnnouncementInput({ title: "x" }), AnnouncementError);
  assert.throws(() => cleanAnnouncementInput({ title: "x".repeat(121), whatChanged: "x" }), /at most 120/);
});
test("an audience that is not all needs at least one value, and roles must be known", () => {
  assert.throws(() => cleanAnnouncementInput({ title: "t", whatChanged: "w", audience: { kind: "batches", values: [] } }), /at least one/);
  assert.throws(() => cleanAnnouncementInput({ title: "t", whatChanged: "w", audience: { kind: "roles", values: ["Pirate"] } }), /Unknown role/);
  assert.throws(() => cleanAnnouncementInput({ title: "t", whatChanged: "w", audience: { kind: "nope" } }), /Choose who/);
});
test("ids count up and are never reused after a delete", () => {
  let { list } = addAnnouncement([], ICT);
  ({ list } = addAnnouncement(list, ICT));
  assert.deepEqual(list.map((a) => a.AnnouncementID), ["ANN-0001", "ANN-0002"]);
  list = removeAnnouncement(list, "ANN-0002");
  assert.equal(nextAnnouncementId(list), "ANN-0002");
  list = removeAnnouncement(list, "ANN-0001");
  assert.equal(nextAnnouncementId(list), "ANN-0001");
  assert.throws(() => removeAnnouncement(list, "ANN-0009"), /not found/);
});
test("audience rules: all, roles, batches, services, people", () => {
  const stu = { UserID: "STU-1", UserType: "Student", Batch: "B14" };
  const enr = [{ ServiceID: "SVC-9" }];
  assert.equal(matchesAudience({ kind: "all", values: [] }, stu, []), true);
  assert.equal(matchesAudience({ kind: "roles", values: ["Teacher"] }, stu, []), false);
  assert.equal(matchesAudience({ kind: "roles", values: ["Student"] }, stu, []), true);
  assert.equal(matchesAudience({ kind: "batches", values: ["B14"] }, stu, []), true);
  assert.equal(matchesAudience({ kind: "batches", values: ["B14"] }, { ...stu, Batch: "" }, []), false);
  assert.equal(matchesAudience({ kind: "services", values: ["SVC-9"] }, stu, enr), true);
  assert.equal(matchesAudience({ kind: "services", values: ["SVC-9"] }, stu, []), false);
  assert.equal(matchesAudience({ kind: "people", values: ["STU-2"] }, stu, []), false);
  assert.equal(matchesAudience({ kind: "wat", values: [] }, stu, []), false);
});
test("a person sees only their announcements, newest first, with unread marked", () => {
  let list = [];
  ({ list } = addAnnouncement(list, { ...ICT, audience: { kind: "batches", values: ["B14"] } }, { now: "2026-11-24T10:00:00Z" }));
  ({ list } = addAnnouncement(list, { title: "Other", whatChanged: "w", audience: { kind: "batches", values: ["B8"] } }, { now: "2026-11-25T10:00:00Z" }));
  ({ list } = addAnnouncement(list, { title: "All", whatChanged: "w", audience: { kind: "all" } }, { now: "2026-11-26T10:00:00Z" }));
  const v = visibleTo(list, { UserID: "S", UserType: "Student", Batch: "B14" }, [], ["ANN-0001"]);
  assert.deepEqual(v.map((a) => [a.AnnouncementID, a.unread]), [["ANN-0003", true], ["ANN-0001", false]]);
});
test("read marks: unknown ids are dropped, repeats merged, all marks every visible one", () => {
  assert.deepEqual(markRead(["A"], ["A", "B", "C"], ["B", "ZZ", "B"]), ["A", "B"]);
  assert.deepEqual(markRead([], ["A", "B"], "all"), ["A", "B"]);
  assert.deepEqual(markRead(["A"], ["A"], undefined), ["A"]);
});
test("audience labels read naturally", () => {
  assert.equal(audienceLabel({ kind: "roles", values: ["Student", "Teacher"] }), "Student and Teacher accounts");
  assert.equal(audienceLabel({ kind: "batches", values: ["B14", "B8", "B9"] }), "batches B14, B8 and B9");
  assert.equal(audienceLabel({ kind: "people", values: ["a", "b"] }), "2 named people");
});
