// Runs every new-UI journey (ui2/testing/e2e/*_*.py) against a running server (U2_BASE, default http://localhost:3111).
//   npm run e2e:ui2            development or production server, started by you: next dev|start -p 3111
// whiteboard_live_check.py saves boards to the live site with the Management key, so it runs only when named: npm run e2e:ui2 -- whiteboard_live
// A journey passes when it exits 0 and prints no "errors [<anything>]" line. Journeys answer every /api call with fake data.
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".py") && f !== "harness.py" && f !== "perf_budgets.py" && (f !== "whiteboard_live_check.py" || only) && (!only || f.includes(only)) && (!process.env.U2_ONLY || process.env.U2_ONLY.split(",").includes(f))).sort();
// Tables become card lists on a phone (by design), so journeys that drive the table run from 768px up. Their pages are still scanned at phone width by the sweep.
const DESKTOP_ONLY = new Set([
  "accounts_import.py", "accounts_journey.py", "accounts_phase2.py", "billing_journey.py",
  // since every table has a phone card (DataTable's default card), these click table rows and so need 768 px or more; phone_cards.py and the width sweeps cover the phone side
  "attendance_export_journey.py", "audit_guides.py", "control_heights.py", "enrollments_journey.py", "pipeline_journey.py", "schedule_journey.py", "services_journey.py", "syllabus_journey.py", "table_tools.py", "tickets_journey.py",
]);
const narrow = Number(process.env.U2_WIDTH || 1280) < 768;
let failed = 0;
// Journeys run several at a time (U2_JOBS, default 4 of the 8 cores). Each answers its own /api calls with fake data and writes its own files, so they do not interact.
const JOBS = Math.max(1, Number(process.env.U2_JOBS || 4));
const runOne = (f) => new Promise((resolve) => {
  const t = Date.now();
  const attempt = () => new Promise((done) => {
    const child = spawn("python3", [path.join(dir, f)], { encoding: "utf8" });
    let out = ""; const timer = setTimeout(() => child.kill("SIGKILL"), 10 * 60 * 1000);
    child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => { clearTimeout(timer); const bad = [...out.matchAll(/^\s*errors\d?\s+(\[.+\])\s*$/gm)].filter((m) => m[1] !== "[]"); done({ ok: code === 0 && bad.length === 0, out, bad }); });
  });
  (async () => {
    // A browser test on a busy machine can lose a race with page hydration. One retry; a pass on retry is reported as FLAKY, not hidden.
    let r = await attempt(); let flaky = false; let firstFailure = "";
    if (!r.ok) { firstFailure = r.out.trim().split("\n").slice(-4).join(" | ").slice(0, 400); const again = await attempt(); if (again.ok) flaky = true; r = again; }
    resolve({ f, r, flaky, firstFailure, secs: Math.round((Date.now() - t) / 1000) });
  })();
});
const queue = files.filter((f) => !(narrow && DESKTOP_ONLY.has(f)));
for (const f of files) if (narrow && DESKTOP_ONLY.has(f)) console.log(`SKIP  ${f}  (desktop only)`);
const report = ({ f, r, flaky, firstFailure, secs }) => {
  if (!r.ok) { failed++; console.log(r.out.split("\n").slice(-25).join("\n")); }
  if (flaky) console.log(`      first attempt failed: ${firstFailure}`);
  console.log(`${r.ok ? (flaky ? "FLAKY" : "PASS") : "FAIL"}  ${f}  ${secs}s${r.bad.length ? `  page errors: ${r.bad[0][1].slice(0, 160)}` : ""}`);
};
await Promise.all(Array.from({ length: JOBS }, async () => { for (let f = queue.shift(); f; f = queue.shift()) report(await runOne(f)); }));
const ran = files.filter((f) => !(narrow && DESKTOP_ONLY.has(f))).length;
console.log(`\n${ran - failed}/${ran} journeys passed`);
process.exit(failed ? 1 : 0);
