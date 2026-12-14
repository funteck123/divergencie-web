// CLASSIC UI IS DISCONTINUED (5 Dec 2026, docs/classic-ui-discontinued.md): no new features or fixes there; this guard stays to keep it that way.
// Guard: the new-UI branch must not change the classic UI (planning/new-ui-migration-plan.md section 6).
//   node scripts/guard-classic.mjs            compares the working tree with the merge-base of HEAD and main
//   GUARD_BASE=<ref> node scripts/guard-classic.mjs   use another base
// Fails (exit 1) when a classic file is modified, deleted or renamed. Only two files may carry a small hook.
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

/** Paths that make up the classic UI. `allowAdd`: new files may be added here (still never modified). */
export const CLASSIC = [
  { prefix: "app/dashboard/", allowAdd: false },
  { prefix: "app/login/", allowAdd: false },
  { prefix: "app/register/", allowAdd: false },
  { prefix: "public/mcq-digitizer/", allowAdd: false },
  { prefix: "prototypes/syllabus-digitizer/", allowAdd: false },
  { prefix: "components/", allowAdd: true },
  { prefix: "app/api/", allowAdd: true }, // existing routes must not change; new additive routes are allowed
  { prefix: "lib/client.js", allowAdd: false },
];

/** The only classic files that may change, and how much (added lines, deleted lines). */
export const HOOKS = {
  "app/api/mcq-config/route.js": { maxAdded: 6, maxDeleted: 9, why: "access fix 14 Dec 2026 (TKT-0563): only Management may read the PC service address" },
  "components/DashboardShell.jsx": { maxAdded: 45, maxDeleted: 6, why: "one switch button" },
  "lib/client.js": { maxAdded: 30, maxDeleted: 6, why: "post-login redirect honours the UI preference" },
  "app/api/schedule/image/route.js": { maxAdded: 6, maxDeleted: 4, why: "weekly image counts only enrollments live this week (TKT-0346); reads only its three tables and may be kept 30 s by the browser (TKT-0507)" },
  "app/api/schedule/admin-image/route.js": { maxAdded: 12, maxDeleted: 40, why: "admin weekly image counts only live enrollments (TKT-0346); entry building moved to lib/adminScheduleEntries.js with an optional ?batch filter (TKT-0345)" },
  "app/dashboard/ambassador/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/interview/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/parent/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/resources/[feature]/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/staff/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/student/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/teacher/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/dashboard/trial/page.js": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "components/ServicesGrid.tsx": { maxAdded: 4, maxDeleted: 80, why: "TKT-0424 (owner answer 3 Dec 2026): the home page course cards stay fixed; the failing request for a live list is removed" },
  "app/api/tickets/route.js": { maxAdded: 3, maxDeleted: 3, why: "TKT-0479 (owner order 4 Dec 2026): the ticket list reads only the tickets table, not the whole database, so a database timeout no longer fails it" },
  "app/api/users/route.js": { maxAdded: 16, maxDeleted: 3, why: "TKT-0479 (the account list reads two tables) and TKT-0500 (an optional Title for teachers and staff, shown to students)" },
  "app/api/me/route.js": { maxAdded: 10, maxDeleted: 3, why: "TKT-0479 (the dashboard data reads only the tables it uses) and TKT-0500 (facilitatorLabels: Title plus last name)" },
  "app/api/schedule/route.js": { maxAdded: 4, maxDeleted: 4, why: "TKT-0479 (owner order 4 Dec 2026): the GET reads only the tables it uses, so a database timeout no longer fails it" },
  "app/api/services/route.js": { maxAdded: 4, maxDeleted: 4, why: "TKT-0479 (owner order 4 Dec 2026): the GET reads only the tables it uses, so a database timeout no longer fails it" },
  "app/api/enrollments/route.js": { maxAdded: 10, maxDeleted: 4, why: "TKT-0479 (the GET reads only the tables it uses) and TKT-0515/0518 (PATCH takes pausedAt and adminNote: pause hides an enrollment from the schedule, Management notes)" },
  "app/api/attendance/route.js": { maxAdded: 4, maxDeleted: 4, why: "TKT-0479 (owner order 4 Dec 2026): the GET reads only the tables it uses, so a database timeout no longer fails it" },
  "app/api/mcq/[...path]/search.test.ts": { maxAdded: 12, maxDeleted: 12, why: "TKT-0479/0502: the mocked database also answers readCollections" },
  "app/api/mcq/mcqRoute.test.ts": { maxAdded: 12, maxDeleted: 12, why: "TKT-0479/0502: the mocked database also answers readCollections" },
  "app/api/mcq/yearlyAccess.test.ts": { maxAdded: 12, maxDeleted: 12, why: "TKT-0479/0502: the mocked database also answers readCollections" },
  "app/api/wb/asset/route.js": { maxAdded: 3, maxDeleted: 3, why: "TKT-0449: page pictures of a DC Note are shared, so a picture not found in the person's own folder is looked for in the shared notes folder" },
  "app/api/dcnotes/route.js": { maxAdded: 34, maxDeleted: 6, why: "TKT-0449/0509: a Study Resources item carries its chapter, type and subject scope; the list and an item open only for people enrolled in that subject today" },
  "app/api/dcnotes/dcnotes.test.ts": { maxAdded: 30, maxDeleted: 4, why: "TKT-0509: tests for the enrolment scope of Study Resources" },
  "components/Nav.tsx": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "components/SessionAttendance.jsx": { maxAdded: 1, maxDeleted: 0, why: "TKT-0385: a comment-only lint suppression, owner agreed 2026-11-01" },
  "app/api/templates/route.js": { maxAdded: 5, maxDeleted: 9, why: "TKT-0409: templates are Management only, reading included (owner request 4 Nov 2026)" },
  "app/api/mcq/[...path]/route.js": { maxAdded: 45, maxDeleted: 20, why: "AS Level and A2 Level courses (owner request 24 Nov 2026): the library, search and saved copies follow the course level, the rules live in lib/solverLevels.js; TKT-0237: question search hits are limited to the student's enrolled subjects, like the library; TKT-0420 (owner request 14 Nov 2026): saved copies answer when the live service is off, logic in lib/solverSavedProxy.js" },
  "app/login/page.js": { maxAdded: 1, maxDeleted: 1, why: "owner request 14 Dec 2026: a gap above the quote box on the sign-in page" },
  "app/api/login/route.js": { maxAdded: 3, maxDeleted: 2, why: "owner approved 14 Dec 2026: sign-in reads accounts and passwords only, not the whole database" },
  "app/api/invoices/pdf/route.js": { maxAdded: 14, maxDeleted: 6, why: "owner request 24 Nov 2026: an invoice opened without signing in shows a sign-in page, not raw JSON, and a signed link opens that one invoice without a login (lib/invoiceShare.js)" },
  "app/api/invoices/share/route.js": { maxAdded: 6, maxDeleted: 8, why: "owner request 24 Nov 2026: the invoice link made for the fee message does not expire" },
  "app/api/invoices/route.js": { maxAdded: 6, maxDeleted: 8, why: "TKT-0430 (owner ticket, 20 Nov 2026): an Inactive student account is never invoiced; the rule lives in lib/billing.js" },
  "app/api/paychecks/route.js": { maxAdded: 22, maxDeleted: 4, why: "TKT-0411/0413: unsent paychecks lose the old sent date and the received mark, every send, unsend and received change gets a precise audit line, and Generate Drafts leaves a sent paycheck alone" },
  "components/UiSwitchButton.jsx": { maxAdded: 1, maxDeleted: 1, why: "the switch button no longer says Beta (owner request 4 Nov 2026)" },
  "components/ResourcesSection.jsx": { maxAdded: 8, maxDeleted: 2, why: "the Syllabus Viewer and Question Solver buttons open the new views (ticket from the user, 2026-10-03)" },
};

/**
 * Pure: changed = [{ status: "A"|"M"|"D"|"R", path, added, deleted }]. Returns a list of violation strings.
 */
export function findViolations(changed) {
  const out = [];
  for (const c of changed) {
    const rule = CLASSIC.find((r) => c.path === r.prefix || c.path.startsWith(r.prefix));
    if (!rule) continue;
    const hook = HOOKS[c.path];
    if (c.status === "A") {
      if (!rule.allowAdd) out.push(`added a file inside the classic UI: ${c.path}`);
      continue;
    }
    if (hook && c.status === "M") {
      if (c.added > hook.maxAdded || c.deleted > hook.maxDeleted) out.push(`${c.path}: hook too large (+${c.added} -${c.deleted}, allowed +${hook.maxAdded} -${hook.maxDeleted}, purpose: ${hook.why})`);
      continue;
    }
    out.push(`${c.status === "M" ? "modified" : c.status === "D" ? "deleted" : "renamed"} a classic file: ${c.path}`);
  }
  return out;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

export function changedFiles(base) {
  const status = git(["diff", "--name-status", "--find-renames", base]).split("\n").filter(Boolean);
  const numstat = Object.fromEntries(git(["diff", "--numstat", base]).split("\n").filter(Boolean).map((l) => {
    const [a, d, ...p] = l.split("\t");
    return [p.join("\t"), { added: Number(a) || 0, deleted: Number(d) || 0 }];
  }));
  const files = status.map((l) => {
    const parts = l.split("\t");
    const code = parts[0][0];
    const p = parts[parts.length - 1];
    return { status: code, path: p, ...(numstat[p] || { added: 0, deleted: 0 }) };
  });
  // files not yet added to git count too
  for (const p of git(["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean)) files.push({ status: "A", path: p, added: 0, deleted: 0 });
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let base = process.env.GUARD_BASE;
  if (!base) {
    try {
      base = git(["merge-base", "HEAD", "main"]);
    } catch {
      console.error("guard-classic: cannot find the merge-base with main");
      process.exit(2);
    }
  }
  const violations = findViolations(changedFiles(base));
  if (violations.length) {
    console.error(`guard-classic: ${violations.length} problem(s) against base ${base.slice(0, 8)}:`);
    for (const v of violations) console.error("  - " + v);
    process.exit(1);
  }
  console.log(`guard-classic: OK (no classic file changed beyond the allowed hooks, base ${base.slice(0, 8)})`);
}
