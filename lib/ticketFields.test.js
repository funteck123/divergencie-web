import test from "node:test";
import assert from "node:assert/strict";
import { cleanCategory, cleanTitle, MAX_TITLE, TICKET_CATEGORIES } from "./ticketFields.js";

test("TKT-0459: the six categories asked for", () => {
  assert.deepEqual(TICKET_CATEGORIES, ["General", "Finance", "IT", "Operations", "HR", "Marketing"]);
});
test("a title is kept on one line and cut", () => {
  assert.equal(cleanTitle("  Fees \n wrong  "), "Fees wrong");
  assert.equal(cleanTitle("x".repeat(500)).length, MAX_TITLE);
  assert.equal(cleanTitle(undefined), "");
  assert.equal(cleanTitle(5), "");
});
test("an unknown category is General", () => {
  assert.equal(cleanCategory("Finance"), "Finance");
  assert.equal(cleanCategory("finance"), "General");
  assert.equal(cleanCategory(undefined), "General");
});
