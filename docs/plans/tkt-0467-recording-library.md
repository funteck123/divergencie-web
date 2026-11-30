# TKT-0467: Recording Library in the Khan Academy layout (plan, not built yet)

Reference captures (course, unit and lesson pages; laptop and phone; full length) are kept on the build machine in `data/ops-work/t467-khan/`.
They are another company's pages, so they are not committed. We copy the layout and the way of moving around, with DivergenCIE colours, logo and words.

## What Khan Academy does
1. **Course page:** left rail with every unit; main area with one row per unit, each lesson a small square that fills as you progress; a legend.
2. **Unit page:** breadcrumb (Subject › Course), "Unit 1: name", the unit's squares, then sections listing each lesson with a video or practice icon.
3. **Lesson page:** title, large player, left list of the unit's lessons (collapsible), About and Transcript tabs, a fixed "Up next" bar.
4. **Phone:** one column; the player at full width; "Up next" fixed at the bottom.

## Mapping to our data
| Khan | Ours | Have it? |
|---|---|---|
| Course | Subject course (0580, 0620 ...) | yes |
| Unit | Chapter | yes; chapter numbers are missing (0) on many records |
| Lesson | Recording | yes (255) |
| Lesson order | Chapter, then date | partly: 1 in 3 older recordings has no date |
| Progress squares | Watched / not watched | **no**: needs recording of watch progress |
| Transcript | none | no (left out) |
| Practice | link to the Question Solver for that chapter | possible |

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | Clean the data: one chapter name and number per course (merge near-duplicates such as the two Physics chapter 1 spellings), natural lesson order | a table of every course and chapter is approved |
| 2 | Course page: unit rail, unit rows with squares, legend, search | matches the capture at 1366 and 412 px wide |
| 3 | Unit page: breadcrumb, lesson list | same |
| 4 | Lesson page: player, collapsible lesson list, About, Up next / Previous | same; keyboard and phone back button work |
| 5 | Progress: mark a lesson watched (on this device first; across devices needs a small server table) | squares fill after watching |
| 6 | Tests: browser journeys for each page, access rules unchanged (hidden recordings never listed) | all pass on the live site |

Order: 1, 2, 3, 4, then 5. Each of 2 to 4 ships on its own, so the library never breaks half-built.

## Decisions for the owner
1. Progress: this device only (quick), or follows the student across devices (a new server table)?
2. "Watched" means: pressed play and reached 80%, or a "Mark as watched" button? Recommended: both.
3. Teachers and Management: same layout, with hidden recordings badged. Recommended: yes.
