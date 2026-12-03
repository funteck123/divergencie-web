import test from "node:test";
import assert from "node:assert/strict";
import { checkSplitFixes, loadSplitFixes, paperIdOf, splitFixFor } from "./splitFixes.mjs";

const T = { "9709_s10_63": { qp: ["1", "2", "3", "4", "5", "6", "7"], ms: null }, "9608_w16_22": { qp: null, ms: ["1", "2", "3"] } };
test("a paper id comes from either file of the pair", () => {
  assert.equal(paperIdOf("/mnt/e/x/9709_s10_qp_63.pdf"), "9709_s10_63");
  assert.equal(paperIdOf("C:\\a\\9608_w16_ms_22.pdf".replace(/\\/g, "/")), "9608_w16_22");
  assert.equal(paperIdOf("/x/notes.pdf"), null);
  assert.equal(paperIdOf(undefined), null);
});
test("a fix is found by the question paper path; papers without one give null", () => {
  assert.deepEqual(splitFixFor("/q/9709_s10_qp_63.pdf", T), { id: "9709_s10_63", qp: ["1", "2", "3", "4", "5", "6", "7"], ms: null });
  assert.deepEqual(splitFixFor("/q/9608_w16_qp_22.pdf", T), { id: "9608_w16_22", qp: null, ms: ["1", "2", "3"] });
  assert.equal(splitFixFor("/q/9709_s10_qp_11.pdf", T), null);
});
test("the table check catches empty, repeated, unordered and odd entries", () => {
  assert.deepEqual(checkSplitFixes(T), []);
  assert.match(checkSplitFixes({ bad: { qp: ["1"] } }).join(), /not a paper id/);
  assert.match(checkSplitFixes({ "9709_s10_63": { qp: [] } }).join(), /non-empty/);
  assert.match(checkSplitFixes({ "9709_s10_63": { qp: ["1", "1"] } }).join(), /repeated/);
  assert.match(checkSplitFixes({ "9709_s10_63": { qp: ["2", "1"] } }).join(), /go up/);
  assert.match(checkSplitFixes({ "9709_s10_63": { qp: ["a"] } }).join(), /whole numbers/);
  assert.match(checkSplitFixes({ "9709_s10_63": {} }).join(), /no list/);
});
test("the real table is sound", () => assert.deepEqual(checkSplitFixes(loadSplitFixes()), []));
