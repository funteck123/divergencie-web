# The classic UI is discontinued

Decision: owner, 5 Dec 2026.

## What it means
- The classic pages (`app/dashboard/`, `app/login/`, `app/register/`, `components/`, `public/mcq-digitizer/`, `prototypes/syllabus-digitizer/`) get no new features and no design changes.
- Fixes go to the new UI (`ui2/`, routes under `app/v2/`). A fix to a classic file is made only when the problem loses data, money or access, and the commit says why.
- New features, pages, buttons and texts are built in the new UI only. The last classic addition was the "DC Study Resources" button (TKT-0509), requested by the owner on 5 Dec 2026.
- Every classic dashboard shows a notice: "This classic view is discontinued. It gets no new features. Use the New UI button above."
- `scripts/guard-classic.mjs` stays: it fails a commit that changes a classic file beyond its listed hook, so the rule is checked by the build.

## What it does not mean (yet)
- The classic pages are not deleted. People can still open them.
- No end date is set. When the owner sets one, it goes in this file, in `CHANGELOG.md` and in the notice above.

## Where this is written
`README.md`, `AGENTS.md`, `CHANGELOG.md`, `scripts/guard-classic.mjs`, the classic dashboard notice (`components/DashboardShell.jsx`) and the Documentation page.
