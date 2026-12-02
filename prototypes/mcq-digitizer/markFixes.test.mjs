import test from "node:test";
import assert from "node:assert/strict";
import { applyMarkFixes, checkMarkFixes, loadMarkFixes } from "./markFixes.mjs";

const T = { "9709_w13_21": { total: 50, marks: { 1: 4, 2: 6, 3: 6, 4: 9, 5: 8, 6: 9, 7: 8 } } };
const paper = () => ({ questions: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ questionNumber: String(n), marks: n === 2 ? 5 : 1 })) });

test("a fix sets the confirmed marks on every question", () => {
  const p = paper();
  assert.equal(applyMarkFixes("9709_w13_21", p, T), true);
  assert.deepEqual(p.questions.map((q) => q.marks), [4, 6, 6, 9, 8, 9, 8]);
});
test("a paper with no fix is left alone", () => {
  const p = paper();
  assert.equal(applyMarkFixes("9709_s99_11", p, T), false);
  assert.equal(p.questions[1].marks, 5);
});
test("a different question split is left alone, so the grader still refuses it", () => {
  const p = paper(); p.questions.pop();
  assert.equal(applyMarkFixes("9709_w13_21", p, T), false);
  assert.equal(p.questions[1].marks, 5);
  assert.equal(applyMarkFixes("9709_w13_21", { questions: undefined }, T), false);
});
test("the table check catches a wrong total and bad numbers", () => {
  assert.deepEqual(checkMarkFixes(T), []);
  assert.match(checkMarkFixes({ "9709_w13_21": { total: 50, marks: { 1: 4, 2: 5 } } })[0], /add up to 9/);
  assert.match(checkMarkFixes({ "9709_w13_21": { total: 60, marks: { 1: 60 } } }).join(), /total must be/);
  assert.match(checkMarkFixes({ "9709_w13_21": { total: 50, marks: { 1: 0, 2: 50 } } }).join(), /positive whole number/);
  assert.match(checkMarkFixes({ bad: { total: 50, marks: { 1: 50 } } }).join(), /not a paper id/);
});
test("the real table adds up for every paper", () => assert.deepEqual(checkMarkFixes(loadMarkFixes()), []));
