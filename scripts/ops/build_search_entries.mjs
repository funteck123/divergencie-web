// TKT-0455 phase 2: builds the question-search text file the website reads (lib/solverSearch.js) and uploads it to the private "solver-cache" bucket.
// Same entries the PC service puts in its index (prototypes/mcq-digitizer/searchWorker.mjs): every library question of 25 characters or more, with the paper's
// component, answer sheet and title. Papers that are not in the live library are left out, so every hit can be opened.
//   set -a; . ./.env.local; set +a; node scripts/ops/build_search_entries.mjs [--dry-run]
import fs from "node:fs"; import os from "node:os"; import zlib from "node:zlib";

const dry = process.argv.includes("--dry-run");
const token = JSON.parse(fs.readFileSync(os.homedir() + "/.dcp1/config.json", "utf8")).token;
const lib = await (await fetch("https://www.divergencie.co.uk/api/mcq/library", { headers: { Authorization: "Bearer " + token } })).json();
const where = new Map();
for (const subjects of Object.values(lib)) for (const comps of Object.values(subjects)) for (const [component, papers] of Object.entries(comps)) for (const p of papers) where.set(p.qpId, { component, msId: p.msId, title: p.title });
const entries = [];
for (const paper of JSON.parse(fs.readFileSync("data/mcq-digitizer/search-index/text.json", "utf8"))) {
  const w = where.get(paper.qpId); if (!w) continue;
  for (const [n, text] of Object.entries(paper.questions)) {
    if (text.trim().length < 25) continue;
    entries.push({ id: `${paper.qpId}:${n}`, text, also: `${w.title} ${w.component}`, qpId: paper.qpId, msId: w.msId, board: paper.board, subject: paper.subject, component: w.component, questionNumber: n, title: w.title });
  }
}
const gz = zlib.gzipSync(JSON.stringify(entries), { level: 9 });
console.log(`library papers ${where.size}, questions ${entries.length}, file ${(gz.length / 1048576).toFixed(1)} MB`);
if (dry) process.exit(0);
const url = (process.env.V7_SUPABASE_URL || "").replace(/\/$/, ""), key = process.env.V7_SUPABASE_SERVICE_ROLE_KEY || "";
if (!url || !key) throw new Error("V7_SUPABASE_URL / V7_SUPABASE_SERVICE_ROLE_KEY missing (load .env.local)");
const r = await fetch(`${url}/storage/v1/object/solver-cache/search/entries.json.gz`, { method: "POST", headers: { Authorization: "Bearer " + key, apikey: key, "Content-Type": "application/json", "x-upsert": "true" }, body: gz });
console.log("upload", r.status, (await r.text()).slice(0, 120));
