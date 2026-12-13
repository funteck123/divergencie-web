// Which yearly-paper components are offered. Shared by the PC service and the website (lib/solverFiles.js).
// Components verified end-to-end (batch-tested against real papers,
// 2026-09-18) -- MCQ, Theory, and Practical. Practical's mark-scheme
// format (compound sub-part labels like "1(a)(i)") originally didn't
// match parse_structured's assumptions (plan file Update 11), but the fix
// built for the same problem on Chemistry/Biology Theory (Update 14)
// turned out to cover Practical too -- re-verified against all 111 real
// Physics Practical papers: 104/111 (94%) (Update 15).
// TKT-0251: English's own real yearly component names ("Paper 2: Reading
// and Writing (Extended)"/"Paper 4: Listening (Extended)") don't match
// the topical library's own English structure at all -- per explicit
// user decision (2026-09-18), the naming mismatch itself is solved by
// exposing these as YEARLY-ONLY components (see populateComponents() in
// index.html, which unions them into the Component dropdown with no
// topical counterpart needed).
//
// "Paper 4: Listening (Extended)" is LIVE (2026-09-18): built a real
// subject/component-specific detector dispatch (parse_structured now
// takes subject/component and picks a chain from
// STRUCTURED_CHAIN_BY_SUBJECT_COMPONENT in extract_mcq.py, instead of
// one universal chain -- Listening's real MS also contains "Exercise N"
// headings but at the wrong granularity, which no universal priority
// order could express) plus two real MS-parsing bug fixes surfaced by
// it (a "8A(a)"-style compound sub-part label; MS tables using singular
// "Mark" not "Marks"). An early glob-based batch check across the whole
// on-disk archive (which double-counts duplicate-folder copies and
// silently skips papers with no MS in the exact same folder) wrongly
// suggested only ~53% -- re-verified against the crawler's own real,
// deduplicated pair list (the ACTUAL set a student sees): 66/67 (99%).
//
// "Paper 2: Reading and Writing (Extended)" is LIVE too (2026-09-18):
// the earlier 32/67 (48%) figure was ITSELF measured wrong -- that batch
// used a naive glob across the whole on-disk archive, which picked up a
// real 2024 syllabus renumbering (Cambridge's own 0510 "Paper 2" now
// means Listening, not Reading & Writing, for 2024+ sessions) that the
// crawler's cover-page verification already correctly filters out of
// the real served library -- those misclassified files were never
// actually reachable by a real student. Re-checked against the crawler's
// real, deduplicated 67-paper list and every genuine failure was the
// SAME already-known cause: the two "Writing" exercises (always the
// last two) share ONE generic marking-criteria section in the MS with
// no individual heading for either -- a real content gap, not a parsing
// bug (open-ended writing has no per-exercise "correct answer" to give,
// just one shared Content/Language rubric). Fixed by having
// find_exercise_labeled_question_starts detect the combined "...
// criteria for Exercises N and M" heading and point BOTH exercise
// numbers at that same real content, and extending parse_structured's
// block-boundary loop to skip past consecutive starts sharing the exact
// same position so both duplicates crop the SAME real content instead
// of one getting everything and the other an empty sliver. Verified:
// 63/67 (94%). The 4 remaining failures are a genuinely different, older
// (pre-2021) MS format that uses a plain bare-numbered "Question/Answer/
// Marks" table instead of "Exercise N" headings at all for the early
// exercises -- a real, distinct third format-era, affecting only 2019-
// 2020 sessions, left as a known documented gap rather than chasing a
// third detector variant for 4 of 67 real papers.
// "Examiner Report" (TKT-0251, 2026-09-18) is a real component too, but a
// different kind: one standalone document per (subject, session, year),
// no qp/ms pairing, no digitizing at all -- just served as a raw PDF (see
// GET /api/yearly-pdf below and the matching frontend branch in
// index.html that skips the whole digitize flow for this component).
const YEARLY_READY_COMPONENTS = new Set([
  "Paper 2: Multiple Choice (Extended)",
  "Paper 4: Theory (Extended)",
  "Paper 6: Alternative to Practical",
  "Paper 2: Non-calculator (Extended)",
  "Paper 4: Calculator (Extended)",
  "Paper 4: Listening (Extended)",
  "Paper 2: Reading and Writing (Extended)",
  "Examiner Report",
  // TKT-0294: A Level Computer Science (9618) real yearly papers, first
  // paper (Paper 2) verified end-to-end against a real 2023 qp/ms pair
  // before being added here -- 8/8 questions extracted, 0 corrupted,
  // extracted total (75) matches the real MS's own printed "Maximum
  // Mark: 75" exactly. All 4 papers use the same structured-question
  // detector and the same MS format across the syllabus, so all 4 are
  // added together rather than gating 1/3/4 behind a separate check.
  "Paper 1: Theory Fundamentals (AS Level)",
  "Paper 2: Fundamental Problem-solving and Programming Skills (AS Level)",
  "Paper 3: Advanced Theory (A Level)",
  "Paper 4: Practical Programming (A Level)",
  // TKT-0304: legacy Computer Science 9608 shares Papers 1 to 3 with 9618 (same names) and adds this Paper 4. 127 of its 155 pairs pass every
  // automatic check (cover, total marks, same question numbers on both sides); the other 28 are excluded in build-yearly-paper-map.mjs.
  "Paper 4: Further Problem-solving and Programming Skills (A Level)",
  // A Level Physics (9702), Chemistry (9701), Biology (9700) real yearly
  // papers. Verified 2026-09-30 by digitizing sampled real qp/ms pairs
  // across 2009-2026 for each subject: Paper 1 MCQ 40/40 questions with
  // an answer for every one (after the structure-diagram option fix in
  // extract_mcq.py), Paper 2 total 60, Paper 4 total 100, Paper 5 total
  // 30, 0 corrupted blocks, totals equal to each MS's printed "Maximum
  // Mark" where the MS prints one. Paper 3 (Advanced Practical Skills) is
  // enabled too (TKT-0300/0301): students answer from the printed question
  // and the recorded results, so the solver can grade the written answers.
  // Its marks are unreliable in the MS, so gradeYearlyQuestion uses a
  // Paper 3 only rule (see there) and refuses to grade when no rule fits.
  "Paper 1: Multiple Choice (AS Level)",
  "Paper 3: Advanced Practical Skills (A Level)",
  "Paper 2: AS Level Structured Questions",
  "Paper 4: A Level Structured Questions (A Level)",
  "Paper 5: Planning, Analysis and Evaluation (A Level)",
  // TKT-0304/0337: A Level Mathematics 9709. Question paper marks read exactly (every sampled paper totals its fixed 75 or 50
  // with no zero-mark question); mark scheme marks do not (0, partial or doubled), so gradeYearlyQuestion uses the QP marks.
  "Paper 1: Pure Mathematics 1",
  "Paper 2: Pure Mathematics 2",
  "Paper 3: Pure Mathematics 3",
  "Paper 4: Mechanics",
  "Paper 5: Probability & Statistics 1",
  "Paper 6: Probability & Statistics 2",
]);
export function isYearlyReadyComponent(component) {
  return YEARLY_READY_COMPONENTS.has(component) || component.startsWith("ZNotes: ") || component.startsWith("Sample Response: ");
}
