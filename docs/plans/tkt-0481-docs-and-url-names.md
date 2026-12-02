# TKT-0481 plan: a documentation site at /docs, and standard page addresses

Status: plan only, nothing built or renamed. Written 2 Dec 2026. Owner answers on 2 Dec 2026: do both (a /docs page in the portal, and rename the addresses); "deeply planned and clearly documented, no mistakes, do not miss anything or leave anything out".

## 1. What the owner asked (from the ticket picture and the answers)
The picture of the Schedule page carries handwriting. It says, in order:
1. Cross out the paragraph under "Offer a Trial / Interview Slot" and "move to how-to guide".
2. "and make documentation", with an arrow to "/docs".
3. "see industry standards for url naming", with a second arrow to the same place.
4. Other marks (columns not aligned, dead space, 1h boxes) were fixed on 1 Dec 2026 (commit 1d370172).

So three separate jobs:
- **A. Documentation site** at `/docs`, the home of every how-to (the removed paragraph is its first page).
- **B. Standard address names** for the documentation pages and for the portal's own pages.
- **C. Link the two:** each portal page can open its how-to.

## 2. Standards the plan follows
These are widely used rules for web addresses. I wrote them from memory of the sources named; each is checked by a test below, not by trust.
- **Cool URIs don't change (W3C, Tim Berners-Lee):** an address is a promise. When a page moves, the old address keeps working (permanent redirect).
- **RFC 3986:** lowercase letters, digits and hyphens only in path words; no spaces, no underscores, no file extensions, no trailing slash.
- **Google Search Central, "URL structure":** readable words, hyphens between words, short, no session ids, one address per page.
- **Nielsen, "URL as UI":** the address names what the person sees; the path reads like the menu (menu "Audit Log" is `audit-log`).
- **Version numbers belong in API paths, not page paths** (the common REST convention). `/v2` is a build label, not a place.
- **Nouns, not verbs;** hierarchy follows the menu; depth of at most four segments.
- **Stable permalinks for docs:** a docs page is addressed by its topic, never by date or number, and its heading anchors are stable.

## 3. What exists today (inventory, 2 Dec 2026)
Signed-in pages, new UI (`app/v2`, 31 page files): `/v2` (sends a person to their home), `/v2/management/{applications, pipeline, accounts, services, schedule, enrollments, billing, recordings, guides, templates, tickets, notifications, audit-log}` plus `/v2/management/[section]`, `/v2/{student, teacher, staff, parent, ambassador, trial, interview}`, `/v2/{syllabus, question-solver, recordings}`, `/v2/resources/[feature]`, `/v2/report`, `/v2/login`, `/v2/register`, `/v2/system` (component gallery).
Signed-in pages, classic UI (`app/dashboard`): `/dashboard/{management, student, teacher, staff, parent, ambassador, trial, interview}` and `/dashboard/resources/[feature]`.
Public pages: `/`, `/about`, `/admissions`, `/careers`, `/contact`, `/pricing`, `/services`, `/services/[slug]`, `/privacy-policy` (also `/privacy`), `/terms-of-service` (also `/tos`), `/login`, `/register`, `/resources`, `/slots` (also `schedule.divergencie.co.uk`), `/app` (the installed app's start address, sends a person home), `/mock`.
API: 67 routes under `/api/*`. **Not renamed** (see section 9).

Findings that drive the plan:
1. `v2` is a version label in a user-facing address, and the app has two parallel trees (`/dashboard/*`, `/v2/*`) for the same places.
2. The new UI's role homes, tabs and side links hard-code `/v2`: 87 source files, 67 of 71 browser journeys, 24 documents, the design lint (`scripts/lint-design.mjs`, `scripts/design-audit.mjs`), `vitest.config.mts`, `scripts/guard-classic.test.mjs`.
3. `lib/uiPreference.js` (`newUiHome()` returns `/v2`), `lib/client.js` (`roleHomePath`) and `app/v2/page.tsx` (`HOME` table) decide where a person lands.
4. `lib/siteSeo.js` lists `/dashboard/`, `/v2/`, `/app/` in the robots disallow list.
5. The installed app starts at `/app` (`app/manifest.js`), so it survives a rename of the pages behind it. There is no service worker, so no cached address can go stale.
6. Saved data: Templates and Guides records hold no portal addresses (checked on live data, 2 Dec 2026: 1 template, 4 guides, 0 path links). Tickets store the page address they were raised on (`Meta.client.page`) as history only.
7. Public names that collide with a natural new name: `/login`, `/register`, `/resources`, `/services`, `/app`. A signed-in area therefore needs its own namespace.

## 4. Decision A: the address scheme (owner to confirm the three marked choices)

### 4.1 Rules
Lowercase, hyphens, nouns, no version, no extension, no trailing slash, at most four segments, one address per page, the path mirrors the menu label.

### 4.2 Signed-in area under `/portal` (choice 1)
`portal` is the site's own word ("DC Portal") and cannot collide with a public page. Alternatives: `/admin` (wrong for students), `/app` (already the install start address). Recommended: `/portal`.

| Today (new UI) | New canonical address |
|---|---|
| `/v2` | `/portal` |
| `/v2/management/<section>` (13 sections, same slugs) | `/portal/management/<section>` |
| `/v2/student`, `/v2/teacher`, `/v2/staff`, `/v2/parent`, `/v2/ambassador`, `/v2/trial`, `/v2/interview` | `/portal/student`, `/portal/teacher`, `/portal/staff`, `/portal/parent`, `/portal/ambassador`, `/portal/trial`, `/portal/interview` |
| `/v2/syllabus`, `/v2/question-solver`, `/v2/recordings` | `/portal/syllabus`, `/portal/question-solver`, `/portal/recordings` |
| `/v2/resources/<feature>` | `/portal/resources/<feature>` |
| `/v2/report` | `/portal/report-issue` (the page is the issue form; noun phrase matches its button) |
| `/v2/login`, `/v2/register` | `/login`, `/register` (one front door; the classic pages already decide the UI by preference) |
| `/v2/system` | `/portal/system` (internal gallery, stays unlinked) |
| `/dashboard/*` (classic) | unchanged now; when the classic UI is retired it redirects to the matching `/portal/*` |

### 4.3 Documentation under `/docs` (choice 2)
```
/docs                                  landing: pick your role, search, popular pages
/docs/<audience>                       one index per audience
/docs/<audience>/<area>/<topic>        one how-to
```
Audiences: `management`, `teacher`, `staff`, `student`, `parent`, `ambassador`, `trial-and-interview`. Example: `/docs/management/schedule/offer-a-trial-or-interview-slot`. Topic slugs are the page's task in plain words (verb phrase is fine for a how-to title; the address is the noun phrase).

### 4.4 Who may read the docs (choice 3)
- Student, parent, teacher, staff, ambassador, trial and interview pages: public (they hold no secrets and help people before they sign in).
- Management pages: readable only by a signed-in Management account, enforced on the server (the text is never put in a public file or bundle).
Alternative: everything signed-in only. Recommended: as above.

## 5. Decision B: how the old addresses keep working
- One permanent redirect (308) table in `next.config.mjs`: `/v2` and `/v2/:path*` map to the `/portal` addresses in section 4.2, exact names, no wildcards that could swallow a typo. Query strings (for example `?course=`, `?v=` on recordings) are carried over.
- Redirects stay at least 12 months. A test lists every old address from section 3 and checks it returns 308 to the right place (live and local).
- Landing code changes in one commit: `lib/uiPreference.js` (`newUiHome`), `lib/client.js` (`roleHomePath`), `app/v2/page.tsx` HOME table, `ui2/features/management/tabs.ts`, `ui2/components/AppShell.tsx` (`SIDE_PAGES`), and every other hard-coded `/v2` found by a repository-wide search (87 files at the time of writing; the search is rerun and must return zero in `app`, `lib`, `ui2`, `scripts` except the redirect table and its test).
- Physical folder rename `app/v2` to `app/portal` (a `git mv`, history kept), together with the paths in `scripts/lint-design.mjs`, `scripts/design-audit.mjs`, `scripts/guard-classic.test.mjs`, `vitest.config.mts` and the docs.
- `lib/siteSeo.js`: add `/portal/` to the robots disallow list (signed-in pages), keep `/v2/` while the redirects live; `/docs/` is allowed and added to the sitemap for the public audiences only.
- Browser journeys (67 files) use `/portal/...`; one dedicated journey keeps testing the old `/v2/...` redirects.
- Not touched: `/api/*`, `/dashboard/*`, public marketing pages and their short forms (`/privacy`, `/tos`), the `schedule.divergencie.co.uk` host rule, the install start address `/app`.

## 6. Decision C: the documentation site
### 6.1 Content and format
- Pages are Markdown files in `content/docs/<audience>/<area>/<topic>.md` with front matter: `title`, `audience`, `summary`, `updated` (a date), `order`, `related` (other slugs).
- Page template: Goal; Before you start; Steps (numbered, one action each); Result; If something goes wrong; Related pages. Plain English by the project's writing rules: short sentences, no em dashes, no filler.
- Screenshots: only of test data, saved as files next to the page; never a real student's name, face, number or link (the repository is public).
- The first page is the removed Schedule paragraph (from `docs/admin-guide.md`), written as `management/schedule/offer-a-trial-or-interview-slot`; `docs/admin-guide.md` then points to it and is kept only as the developer copy.

### 6.2 The renderer
- `app/docs/[[...slug]]/page.tsx` reads the Markdown at build time, renders it with the new UI's tokens (no raw colours, radii or heights, so `npm test` design lint passes), and shows a left tree (audience, area), a heading outline on the right, previous and next links, and the "updated" date.
- Search: a small client-side filter over titles, summaries and headings built at build time (no outside service, nothing sent anywhere).
- Heading anchors are stable (`#steps`, `#if-something-goes-wrong`); a test fails if a heading changes without a redirect note.
- Management pages: a server check on the session before rendering; a signed-out request gets the sign-in page, not the text.
- Phone: one column, tree behind a button, no sideways scroll; keyboard and screen-reader order tested (the same axe check the journeys already run).
- `<title>`, description and canonical link per page; public audiences in the sitemap; `noindex` on Management pages.

### 6.3 Opening the right page from the portal
- Each portal page gets one "How to" link in its title bar (label only, no helper sentence, per the design rules) that opens its doc in the same tab. The mapping lives in one file (`ui2/features/docs/docLinks.ts`), so a page cannot link to a missing doc: a test checks every mapped slug exists.
- The Schedule page's removed paragraph is replaced by exactly this link.

### 6.4 Coverage: nothing left out
The first release has one how-to for every screen a person can reach. The coverage is a test, not a promise: `docs/coverage.json` lists every portal page (read from the route tree) and the doc that covers it, or an explicit waiver with a reason; the test fails when a page has neither.
- Management (13): applications, pipeline, accounts (create, import, delete, welcome message), services, schedule (offer a slot, reschedule requests, attendance, conflicts), enrollments, billing (invoices, paychecks, monthly actions, approve payment, reminders), recordings, guides, templates, tickets, notifications, audit log.
- Student (9): My Info, schedule and reschedule, attendance, invoices and paying (the new Pay online), recordings library, syllabus and drawing, Question Solver (practice, yearly papers, solved papers), DC Whiteboard, reporting an issue.
- Parent (3): the child's schedule, invoices, attendance.
- Teacher (4): schedule, logging attendance, paychecks, resources.
- Staff (3): timesheet, paychecks, resources.
- Ambassador (2) and Trial and interview (3): what happens next, booking a slot, offer letter.
- Common (4): signing in and out, installing the app on a phone, the new and classic UI switch, getting help (tickets).
About 41 pages. Each is written from the live screen, not from memory of the code, and checked against it by a person with the page open.

### 6.5 Quick interactive guides (added 2 Dec 2026 from TKT-0483)
TKT-0483 asks for the Billing note "How a bill moves" to move into the docs, as a how-to with a quick interactive guide. The portal already has a guided tour component (`ui2/components/GuideTour.tsx`, used for the student page). The plan reuses it:
- The note's text moves, word for word, to `/docs/management/billing/how-a-bill-moves` (lifecycle: Draft, then Sent, then needs approval, then settled; use the status filter or the By status view to jump to a stage).
- The same page offers "Start the quick guide", which runs a short tour on the live Billing screen (status badge, Send, Unsend, Approve or Partial, By status view).
- The blue note on the Billing page is removed only after that docs page and its How to link exist (phase 3, Management batch), so nobody loses the explanation in between. It stays until then.
- The same method serves every other long explanation in Management screens: text goes to a how-to, the screen gets a How to link, the tour is added where a task has more than three steps.

## 7. Phases (each ships alone, each can be rolled back by one revert)
1. **Docs skeleton and first page.** Renderer, tree, search, access rule, `docs/coverage.json` test, the Schedule how-to, the How to link on the Schedule page. No addresses change yet. Proof: unit tests, journey on laptop and phone, public page readable signed out, Management page refused signed out, Sentry clean.
2. **Address rename.** The `git mv`, the redirect table, landing code, tests, robots and sitemap, all in one deploy. Proof: the redirect test (every old address, local and live), the full browser suite on `/portal`, a signed-in walk of every role's home on the live site, the installed-app start (`/app`) still lands on the right home, no new Sentry events for 24 hours.
3. **Docs content, Management first.** The 13 Management pages, then the others, in the order of section 6.4. Proof per batch: coverage test green, every link and screenshot checked, a person reads each page against the live screen.
4. **Retire `/dashboard/*` later,** only when the owner decides the classic UI ends: redirect each classic address to its `/portal` page.

## 8. Risks and how each is covered
| Risk | Cover |
|---|---|
| A bookmarked or shared `/v2/...` address breaks | 308 table, 12-month minimum, redirect test for every old address |
| A hard-coded `/v2` is missed | repository-wide search must return zero outside the table and its test; the browser suite fails on a dead link |
| A query string is lost | redirect test includes `?course=`, `?v=` and other live parameters |
| The installed app opens a wrong page | start address `/app` is unchanged; checked on the live site |
| A Management how-to leaks | server-side session check, no static file, test signs out and expects the sign-in page |
| Real student data in a screenshot | test data only; the repository is public |
| Two UIs diverge during the change | rename is one deploy; the classic tree is not touched |
| Search engines index signed-in pages | robots disallow plus `noindex` on Management docs |
| Docs go stale | `updated` date on every page, coverage test, and a "docs updated" line required in each feature's changelog entry from phase 3 on |

## 9. Out of scope and why
- `/api/*` paths: the command-line tool (`dcp1`), the daily upload task, the owner's other tools and the payment links depend on them.
- Classic `/dashboard/*` addresses until the owner retires the classic UI.
- Public marketing page addresses (already lowercase, hyphenated, short).
- Renaming accounts, services or other records.

## 10. Owner choices to confirm before phase 2
1. Signed-in namespace: `/portal` (recommended) or another word.
2. Docs address: `/docs` as written.
3. Docs access: public for everyone except Management (recommended), or all signed-in only.
Phase 1 does not depend on choice 1 and can start on your word.
