import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AUDIENCES, canRead, checkDocs, findDoc, isPublic, loadDocs, outline, parseFrontMatter, treeOf, validSlug } from "./docs.js";

const doc = (o = {}) => ({ slug: "student/schedule/see-your-classes", audience: "student", area: "schedule", topic: "see-your-classes", title: "See your classes", summary: "s", updated: "2026-12-03", order: 1, related: [], frontAudience: "student", body: "## Goal\nx", ...o });

test("front matter is read, and a missing or broken block is an error", () => {
  const r = parseFrontMatter("---\ntitle: A: b\nrelated: x, y\n---\nBody\n## H");
  assert.equal(r.data.title, "A: b");
  assert.equal(r.data.related, "x, y");
  assert.equal(r.body, "Body\n## H");
  assert.throws(() => parseFrontMatter("no block"), /Missing front matter/);
  assert.throws(() => parseFrontMatter("---\nbad line\n---\nx"), /Bad front matter line/);
});
test("slugs are lowercase words with hyphens, 2 to 4 parts", () => {
  for (const ok of ["management/schedule/offer-a-slot", "student/x"]) assert.equal(validSlug(ok), true, ok);
  for (const bad of ["one", "a/b/c/d/e", "Management/x", "a/b_c", "a//b", "a/../b", "a/b.md", "a/-b"]) assert.equal(validSlug(bad), false, bad);
});
test("Management pages need a Management session; every other audience is public", () => {
  const m = doc({ audience: "management" });
  assert.equal(isPublic(m), false);
  assert.equal(canRead(m, null), false);
  assert.equal(canRead(m, { userType: "Student" }), false);
  assert.equal(canRead(m, { userType: "Management" }), true);
  assert.equal(canRead(doc(), null), true);
});
test("the tree leaves out pages the person may not read, and empty audiences", () => {
  const docs = [doc(), doc({ slug: "management/schedule/x", audience: "management", frontAudience: "management", topic: "x" })];
  assert.deepEqual(treeOf(docs, null).map((t) => t.audience), ["student"]);
  assert.deepEqual(treeOf(docs, { userType: "Management" }).map((t) => t.audience), ["management", "student"]);
});
test("findDoc takes only clean address parts: no path tricks", () => {
  const docs = [doc()];
  assert.equal(findDoc(docs, ["student", "schedule", "see-your-classes"])?.title, "See your classes");
  assert.equal(findDoc(docs, ["student", "..", "schedule"]), null);
  assert.equal(findDoc(docs, ["student", "schedule", "see-your-classes.md"]), null);
  assert.equal(findDoc(docs, []), null);
  assert.equal(findDoc(docs, "student/schedule/see-your-classes"), null);
});
test("checkDocs reports each kind of problem", () => {
  const p = checkDocs([doc({ title: "", updated: "3 Dec", frontAudience: "teacher", related: ["nope/nothing"], body: "a — b" })]);
  for (const part of ["missing title", "updated must be a date", "does not match its folder", "does not exist", "em dash"]) assert.ok(p.some((x) => x.includes(part)), part);
  assert.deepEqual(checkDocs([doc()]), []);
});
test("outline gives stable anchors for ## headings only", () => {
  assert.deepEqual(outline("# T\n## If something goes wrong\ntext\n### Sub\n## Steps"), [{ text: "If something goes wrong", id: "if-something-goes-wrong" }, { text: "Steps", id: "steps" }]);
});
test("loadDocs reads a folder tree and sorts by audience, area, order", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docs-"));
  fs.mkdirSync(path.join(root, "student", "schedule"), { recursive: true });
  fs.writeFileSync(path.join(root, "student", "schedule", "b.md"), "---\ntitle: B\naudience: student\nsummary: s\nupdated: 2026-12-03\norder: 2\n---\nx");
  fs.writeFileSync(path.join(root, "student", "schedule", "a.md"), "---\ntitle: A\naudience: student\nsummary: s\nupdated: 2026-12-03\norder: 1\n---\nx");
  assert.deepEqual(loadDocs(root).map((d) => d.slug), ["student/schedule/a", "student/schedule/b"]);
  assert.deepEqual(loadDocs(path.join(root, "missing")), []);
});
test("every page in content/docs is sound and its audience is known (the real files)", () => {
  const docs = loadDocs();
  assert.ok(docs.length >= 1, "at least the first page exists");
  assert.deepEqual(checkDocs(docs), []);
  assert.ok(docs.every((d) => AUDIENCES.includes(d.audience)));
});
