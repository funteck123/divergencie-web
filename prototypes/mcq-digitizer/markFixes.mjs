// TKT-0304: A Level Mathematics 9709 papers whose printed marks the extractor could not read for every question. For each such paper
// the marks of every question were read by eye from the printed question paper and written in maths9709-marks.json, with the paper's
// printed total (75 or 50). applyMarkFixes() sets those marks on the digitized paper, so the "marks add up to the paper total" check
// the grader makes passes for the right reason: the numbers are the printed ones, not a guess.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "maths9709-marks.json");
let table = null;
let tableMtime = 0;
/** Reads the table again whenever the file changes, so a new correction needs no restart of the service. */
export function loadMarkFixes() {
  const m = fs.statSync(FILE).mtimeMs;
  if (!table || m !== tableMtime) { table = JSON.parse(fs.readFileSync(FILE, "utf8")); tableMtime = m; }
  return table;
}

/** Problems with the table itself: wrong total, bad numbers. An empty list means every entry adds up to its printed total. */
export function checkMarkFixes(t = loadMarkFixes()) {
  const out = [];
  for (const [id, e] of Object.entries(t)) {
    if (!/^9709_[smw]\d\d_\d\d$/.test(id)) out.push(`${id}: not a paper id`);
    if (![50, 75].includes(e.total)) out.push(`${id}: total must be 50 or 75`);
    const vals = Object.values(e.marks || {});
    if (vals.length === 0 || vals.some((v) => !Number.isInteger(v) || v <= 0)) out.push(`${id}: every question needs a positive whole number of marks`);
    if (vals.reduce((s, v) => s + v, 0) !== e.total) out.push(`${id}: marks add up to ${vals.reduce((s, v) => s + v, 0)}, printed total is ${e.total}`);
  }
  return out;
}

/**
 * Sets the confirmed marks on result.questions. Only when the paper has a fix AND the digitized question numbers are exactly the ones in the
 * fix (a different split means the fix was read against another layout, so it is left alone and the grader refuses as before).
 * Returns true when it applied.
 */
export function applyMarkFixes(paperId, result, t = loadMarkFixes()) {
  const e = t[paperId];
  if (!e || !Array.isArray(result?.questions)) return false;
  const have = result.questions.map((q) => String(q.questionNumber));
  const want = Object.keys(e.marks);
  if (have.length !== want.length || !want.every((n) => have.includes(n))) return false;
  for (const q of result.questions) q.marks = e.marks[String(q.questionNumber)];
  return true;
}
