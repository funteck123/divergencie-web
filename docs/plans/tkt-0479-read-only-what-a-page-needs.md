# TKT-0479 plan: read only what each request needs

Status: plan only, no code changed. Written 2 Dec 2026.

## Problem (measured 1-2 Dec 2026, 21 pages, two runs)
- Most pages are ready in 0.4 to 2.5 s. Stalls of 8 to 28 s move between pages from run to run (Accounts 28 s, then 13 s, then 0.9 s).
- Cause: every API request calls `readDB()` (91 calls in 58 files). `readDB()` runs the SQL function `read_full_db`, which returns every collection in one blob, then deep-copies it. A page that needs one table still pays for all of them.
- The database sometimes cancels that query ("canceling statement due to statement timeout": Sentry WEB-15 and WEB-16, 64 events on 30 Nov). A cancelled read is a failed page.
- Already done (part 1, 1b9f3006): the browser keeps each tab's last data, so a reload or revisit shows data at once.

## Goal
A first visit to any page reads only the tables that page uses, so no request waits on, or fails because of, the whole database.

## Steps (each one ships on its own and can be rolled back)
1. **Add `readCollections(names)`** next to `readDB()` in `lib/db-supabase.js`: one query per named table, run in parallel, returns an object with only those keys. Same shape as `readDB()`, so a route changes one line. Keep `readDB()` untouched.
2. **Convert the read-only GET routes first**, busiest first (from the benchmark): `/api/users`, `/api/services`, `/api/enrollments`, `/api/schedule`, `/api/attendance`, `/api/me`, `/api/tickets`. These are the ones the admin and student pages call on every visit. Each route's table list is already visible in its code (for example `/api/users` needs users, credentials, enrollments, invoices, paychecks, trial, interview and attendance items; `/api/schedule` needs scheduleItems and services).
3. **Leave write routes alone.** They need the whole object to write back; they run rarely and a stall there is not seen as a slow page.
4. **Keep the 30 s in-process cache per table**, cleared on any write to that table (today's rule, finer grain), so repeat reads stay free.
5. **Slim `/api/me` and `/api/users`** if step 2 is not enough: they join many tables. Return only the fields the screens show.
6. **Add an index** where Supabase shows a slow table scan (check with `EXPLAIN` on the biggest tables: scheduleItems about 600 rows and growing, attendanceItems).

## Proof for each step (before it counts as done)
- Run `data/ops-work/t479/bench.py` before and after on the live site; keep both JSON files. Target: no page above 3 s on first visit in 3 runs in a row.
- Compare each converted route's JSON with the old route's JSON for the same user (same keys, same values) using the Management token, read only.
- Sentry: no new "readDB" or statement-timeout events in the 24 hours after each step.
- `npx vitest run`, `npm test`, the browser journeys, and one live check per step; commit and CHANGELOG per step.

## Risks
- A route that reads a table not on its list returns a missing collection. Mitigation: `readCollections` throws on an unknown name, and the tests list the tables for each converted route.
- Fresh reads cost more queries per request. Mitigation: parallel queries, the per-table cache, and measuring before and after.

## Not in this plan
- Moving to a different database, rewriting the write path, or changing what the pages show.

## Decision needed from the owner
- Go ahead with step 1 and step 2 (about one working session)? If yes, I start with `/api/users` (the 28 s page) and report the benchmark.
