<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Commit format and release workflow

Follow `CONTRIBUTING.md` for every commit: Conventional Commits format
(`feat`/`fix`/`docs`/`chore`/`refactor`/`perf`), update `CHANGELOG.md`'s
`[Unreleased]` section in the same commit, and never push to `origin`
without asking first — it auto-deploys straight to production.

# Tickets (owner, 1 Jan 2027)

Whenever tickets come in, check them: list the newest tickets and open their pictures at the start of a task and again before finishing.

# Buttons (owner, 1 Jan 2027)

Never style a button or action as a text hyperlink (underlined or bare coloured text). Every button looks like a button.

# No AI attribution (owner, 1 Jan 2027, standing rule)

Never add `Co-Authored-By`, session links or any other Claude or Anthropic attribution to commits, pull requests or files.

# Sign-in page (owner, 31 Dec 2026)

The portal's sign-in page is `/login` (`app/login/page.js`). It is in use even though `app/login/` appears in the classic list below.
`/v2/login` (`app/v2/login/`) is deprecated: it only forwards to `/login`. Never link to or build on it. Do not delete it.

# The classic UI is discontinued

Owner decision, 5 Dec 2026. Do not add features, pages, buttons or texts to the classic UI (`app/dashboard/`, `app/login/`, `app/register/`, `components/`, `public/mcq-digitizer/`, `prototypes/syllabus-digitizer/`). Build in the new UI (`ui2/`, `app/v2/`). Fix a classic file only when a bug loses data, money or access, and say why in the commit. Details: `docs/classic-ui-discontinued.md`. `scripts/guard-classic.mjs` enforces it.
