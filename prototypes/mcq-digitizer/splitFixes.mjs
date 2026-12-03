// TKT-0304: papers whose question split was read wrong by the extractor (a line that starts with a number became a false question, for example
// "8 children out of 10 ..." inside question 7). splitFixes.json lists, per paper, which question numbers are real in the question paper (qp) and in the
// mark scheme (ms); each list was taken by eye from the printed paper. The wrapper extract_fixed.py applies them. A missing list means "no change".
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "splitFixes.json");
let table = null, tableMtime = 0;
export function loadSplitFixes() {
  const m = fs.statSync(FILE).mtimeMs;
  if (!table || m !== tableMtime) { table = JSON.parse(fs.readFileSync(FILE, "utf8")); tableMtime = m; }
  return table;
}

/** "…/9709_s10_qp_63.pdf" or "…/9709_s10_ms_63.pdf" -> "9709_s10_63"; anything else -> null. */
export function paperIdOf(filePath) {
  const m = /^(\d{4})_([smw]\d\d)_(?:qp|ms)_(\d\d?)\.pdf$/i.exec(path.basename(filePath || ""));
  return m ? `${m[1]}_${m[2]}_${m[3]}` : null;
}

/** The fix for the paper behind this question paper path, or null. */
export function splitFixFor(qpPath, t = loadSplitFixes()) {
  const id = paperIdOf(qpPath);
  const e = id ? t[id] : null;
  return e && (e.qp || e.ms) ? { id, qp: e.qp ?? null, ms: e.ms ?? null } : null;
}

/** Problems with the table itself: numbers must be unique whole-number strings in order. */
export function checkSplitFixes(t = loadSplitFixes()) {
  const out = [];
  for (const [id, e] of Object.entries(t)) {
    if (!/^\d{4}_[smw]\d\d_\d\d?$/.test(id)) out.push(`${id}: not a paper id`);
    for (const k of ["qp", "ms"]) {
      const l = e[k];
      if (l == null) continue;
      if (!Array.isArray(l) || l.length === 0) { out.push(`${id}.${k}: must be a non-empty list or null`); continue; }
      if (l.some((n) => !/^[1-9]\d?$/.test(String(n)))) out.push(`${id}.${k}: numbers must be whole numbers`);
      if (new Set(l.map(String)).size !== l.length) out.push(`${id}.${k}: repeated number`);
      if (l.map(Number).some((n, i, a) => i > 0 && n <= a[i - 1])) out.push(`${id}.${k}: numbers must go up`);
    }
    if (!e.qp && !e.ms) out.push(`${id}: no list given`);
  }
  return out;
}
