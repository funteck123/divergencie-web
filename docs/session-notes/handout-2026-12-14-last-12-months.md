# Handout: the last 12 months (to 14 December 2026)

The repository starts on 24 May 2026, so this covers the whole project. It is written for whoever picks it up next.

Sources: commit messages, `CHANGELOG.md`, the ticket list and the last working session. Older features were not re-tested for this note.
This repository is PUBLIC: no student or staff names, no money figures, no sheet links, no passwords here.

## 1. What the product is

A tuition-business portal at www.divergencie.co.uk: accounts, services, enrollments, schedule, attendance, invoices and paychecks, plus
study tools (question solver, syllabus viewer, whiteboard, recordings, study resources).

- Next.js 16.4, React 19. Deployed on Vercel from `main` (every push goes live).
- Data: Supabase (JSON collections and a few tables, private storage buckets).
- Big files: private Hugging Face dataset (question pictures, past papers, solved papers, audio).
- A service on one PC (`question-solver.service`, reached through a tunnel) still does the paper processing.
- New UI: `ui2/` and `app/v2/`. The classic UI is discontinued (`docs/classic-ui-discontinued.md`).

## 2. What was built, by month

| Month | Commits | Main work |
|---|---|---|
| May | 20 | Restored the first version; database sandbox and import from spreadsheets. |
| Jun | 169 | Postgres schema, Supabase sign-in, first portals for every role (later rebuilt). |
| Jul | 225 | The current app: scheduling, services with rates, enrollments, invoices and payslips with PDF, account types, CLI and MCP server, error monitoring, tickets. |
| Aug | 233 | Billing approval flow, pipeline for trials and interviews, attendance, lead and registration forms, question solver (first version), syllabus tools. |
| Sep | 239 | Question solver inside the app: yearly and topical papers, AI grading, progress and leaderboards. Impersonation, installable app, registration restyle. |
| Oct | 203 | New UI rebuilt screen by screen to parity. Recordings dataset and YouTube tooling. Public legal pages. Many solver subjects added. |
| Nov | 88 | Recording Library, carry-over billing, question search, DC Whiteboard, public time picker, self-marking and teacher check. |
| Dec (to 14th) | 115+ | Whiteboard parity and gallery, shared annotation tools, DC Study Resources, announcements, solver moving off the PC. |

Over the whole period: 523 `feat` and 523 `fix` commits (of 1,292 counted on 14 December).

## 3. The last day of work (14 December)

- Saved answers and drawings are readable only by their owner, parent, teachers and Management. Stylus palm rejection (simulated, not on a real tablet).
- Past-paper and solved PDFs and listening audio open with the PC off. Students were refused every solved paper; fixed.
- Whiteboard: dashboard, gallery, board; Back retraces it; the gallery appears at once.
- Wide tables show a sideways scrollbar and keep ID and name in place (the one exception to "no scrollbars").
- Enrollments controls on one line; class times line up; "DC Recordings".
- Trial rebuild of DC Study Resources at `/v2/study-resources-dev` (three layouts), for teachers, Management and "view as student".
- Ticket drawing: eraser, and "Add blank page".

## 4. Open now

45 tickets were open before the newest changes were closed out; check `/api/tickets` for the live list. TKT-0574 to 0577 had not been read when this was written.

| Item | State |
|---|---|
| TKT-0568 Resources block layout | Waiting for the owner to pick 2A, 2B or 2C. |
| TKT-0569, 0570 Classroom, ZNotes, sample responses in Study Resources | In the trial page, untested there except that the button shows. Old places stay until the owner says remove. |
| TKT-0565, 0572 | Deployed, waiting for the owner to try. |
| TKT-0455 Solver independent of the PC | Still on the PC: opening yearly papers in the solver, worksheet QP/MS links, own uploads, teacher-check saves, old question pictures. |
| TKT-0563 Handwritten answers | Account deletion leaves drawings in storage; privacy text should say AI reads handwriting. |
| TKT-0358 Recordings to YouTube | Daily Windows task, 6 per quota day (resets 16:00 MYT). Keep 12 or more ready. |

## 5. Rules that matter

- Follow `CONTRIBUTING.md`: Conventional Commits, `CHANGELOG.md` in the same commit.
- Back up to `backups/` before any data change. Never bulk-patch all records. Write through the API, not the database.
- A ticket means a real `/api/tickets` ticket. Student-facing close messages never name the owner.
- Free AI models only, unless the owner approves a paid one.
- `fast-dev` mode (`~/.claude/fast_dev_state`): when on, checks are skipped and every reply is tagged.
- More rules and traps: the assistant's memory index for this project.

## 6. Useful commands

| Task | Command |
|---|---|
| Unit tests | `npm run test:ui2` |
| Browser journey | `python3 ui2/testing/e2e/<name>.py` with a dev server on port 3111 |
| Design and classic guards | `npm run lint:design`, `npm run guard:classic` |
| Videos ready to upload | `python3 scripts/ops/raw_ready.py --level ... --subject ... --chapter ... --dry-run` |
| Solver files to cloud (after adding papers) | `python3 scripts/ops/solver_files_to_hf.py` |

Earlier handouts in this folder go deeper on billing, recordings and tickets.
