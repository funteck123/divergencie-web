// Runs only the browser journeys that cover what changed (uncommitted files plus commits not on origin/main), in parallel.
//   npm run e2e:changed          then run the full  npm run e2e:ui2  once before pushing.
// A changed file under ui2/features/<name>/ picks every journey that mentions <name> (a route or a word); a change to a shared part (ui2/components, ui2/styles, ui2/lib, ui2/queries, lib) adds a
// small core set that touches every page. The list is printed so nothing is hidden.
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const sh = (c) => execSync(c, { encoding: "utf8" }).split("\n").filter(Boolean);
const changed = [...new Set([...sh("git diff --name-only HEAD"), ...sh("git diff --name-only origin/main...HEAD"), ...sh("git ls-files --others --exclude-standard")])];
const dir = "ui2/testing/e2e";
const journeys = fs.readdirSync(dir).filter((f) => f.endsWith(".py") && !["harness.py", "perf_budgets.py", "whiteboard_live_check.py"].includes(f));
const text = Object.fromEntries(journeys.map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8").toLowerCase()]));
const CORE = ["layout_consistency.py", "control_heights.py", "table_tools.py", "guards_journey.py", "portals_journey.py", "level1_journey.py"];
const pick = new Set();
for (const file of changed) {
  const feature = /^ui2\/features\/([^/]+)\//.exec(file)?.[1] ?? /^app\/v2\/(?:management\/)?([^/]+)\//.exec(file)?.[1] ?? /^app\/api\/([^/]+)\//.exec(file)?.[1];
  if (feature) for (const f of journeys) if (text[f].includes(feature.toLowerCase())) pick.add(f);
  if (/^(ui2\/(components|styles|lib|queries)|lib)\//.test(file)) for (const f of CORE) pick.add(f);
  if (file.startsWith(dir + "/") && file.endsWith(".py")) pick.add(path.basename(file));
}
const list = [...pick].filter((f) => journeys.includes(f)).sort();
console.log(`changed files: ${changed.length}; journeys chosen (${list.length}): ${list.join(" ") || "none"}`);
if (!list.length) process.exit(0);
try { execSync("node ui2/testing/e2e/run-all.mjs", { stdio: "inherit", env: { ...process.env, U2_ONLY: list.join(",") } }); } catch { process.exit(1); }
