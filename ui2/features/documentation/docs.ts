/**
 * Owner request, 5 Dec 2026: explanations do not sit on the pages. They live here, one section per role. For now only Management can open the
 * documentation page and it shows every role. Later each role (Student, Teacher, Parent, Management) opens it and sees only its own section: `docsFor(role)`.
 */
export type DocRole = "Student" | "Teacher" | "Parent" | "Management";
export interface DocEntry { page: string; title: string; text: string }

export const DOCS: Record<DocRole, DocEntry[]> = {
  Student: [
    { page: "Question Solver", title: "Score trend", text: "The chart shows the score of each Test, day by day. Every day has the same width and a label stands on every other day (1, 3, 5, 7 and so on); the hour of a Test sets its place inside its day. The dashed green line is the level that counts as solved (70%)." },
    { page: "Question Solver", title: "Reading a dip in the score trend", text: "Scores go up and down for everyone. When your last Tests dip, open the Mistakes tab, fix two or three of the chapters at the top, and the next Test climbs." },
    { page: "Question Solver", title: "Mistakes", text: "Each subject lists its chapters with the most mistakes first. Start at the top: that chapter gives you the most to win back. Past papers are not listed here." },
    { page: "Question Solver", title: "Leaderboard", text: "The leaderboard ranks students by how many questions they have answered. It shows volume, not marks." },
    { page: "Question Solver", title: "Upload your own paper", text: "Upload a multiple-choice question paper and its mark scheme. Papers you upload are not saved to your progress history." },
    { page: "Question Solver", title: "Marking: AI grading or mark it yourself", text: "AI grading: the grader marks each answer against the mark scheme. Mark it myself: you read the mark scheme and give your own marks, and your teacher can check them later. When you mark yourself, compare your answer with the answer shown, then give yourself marks. Leave a question empty to skip it." },
    { page: "Question Solver", title: "What counts as solved, and as correct", text: "A paper counts as solved once you score 70% or more on it in Test mode. Tried means you opened it in any mode. On structured questions, a question only counts as correct if it scored full marks; the score on each one shows how close a partial answer got." },
    { page: "Interview", title: "Request an interview", text: "Pick the service you are interviewing for. You do not choose a time: a slot is assigned once your request is approved." },
    { page: "Study Resources", title: "DC Study Resources", text: "Notes and guides from DivergenCIE, by subject and chapter. Each one opens in the DC Whiteboard as your own copy, so you can write on it. You see only the subjects you are enrolled in." },
  ],
  Teacher: [
    { page: "Question Solver", title: "Teacher check", text: "The list shows papers where the student gave their own marks. Open one to check them." },
    { page: "My Schedule", title: "Sessions", text: "Your sessions show with your title and last name, for example Mr or Ms. Open a session to see its students and mark attendance." },
  ],
  Parent: [
    { page: "My Info", title: "My Info", text: "Your details and your child's links are on one page. Region and Links sit in their own strip." },
  ],
  Management: [
    { page: "Notifications", title: "What the list is", text: "Everything that waits for Management. It updates when you open the page. The list sends nothing; announcements are sent from the box below it." },
    { page: "Announcements", title: "Wording", text: "The wording is built in one fixed format: greeting, what changed, from, to, first affected date, who is affected, contact, sign-off." },
    { page: "Resources tools", title: "Student Resources Tools", text: "Turn any Resources button on or off for every student at once, without a code change." },
    { page: "Resources tools", title: "MCQ Digitizer extraction service", text: "The current Cloudflare tunnel URL for the extraction service. Update it whenever the tunnel restarts. Every student request routes through this one value, so no redeploy is needed." },
    { page: "Templates", title: "Message templates", text: "Texts staff send again and again, for example a payment reminder or a payment acknowledgement. Only Management can see and change them." },
    { page: "Services", title: "Open to", text: "Trial books Student-open services; each Interview track books its own matching group (Teacher, Staff, Ambassador)." },
    { page: "Services", title: "Resource links", text: "Shown on the Student's and Teacher's own Resources section for this service." },
    { page: "Services", title: "Named links", text: "Free-form and named, for example a Book service with a \"Questions\" link and an \"Answers\" link." },
    { page: "Services", title: "Optional components", text: "For example distinct exam papers within one subject. Most subjects need just one, left unnamed." },
    { page: "Services", title: "Rates", text: "Whoever enrolls in this batch picks one. A rate can be reserved for one group." },
    { page: "Billing", title: "How amounts are calculated", text: "Amount is auto-calculated: (service monthly cost / scheduled hours) x attended hours. INR Amount is auto-converted using the exchange rate as of the 1st of the invoice or paycheck's own month. Only INR Due is adjustable by hand, for tracking partial payments." },
    { page: "Billing", title: "Create Invoice and Create Paycheck", text: "Use these for one-off exceptions that Generate Drafts will not create." },
    { page: "Tickets", title: "Service Status", text: "Covers the online Question Solver (question list, past papers) and the Syllabus Viewer. It is a live check, not the daily automated alert." },
    { page: "Attendance export", title: "Export sheet", text: "One row per attendance record, plus a \"Not logged\" row for each past session of a service this account is enrolled in that has no record. It opens in Excel and Google Sheets." },
    { page: "Pipeline", title: "Pending Requests", text: "Pending Requests is a table, like Accounts. Open slots show in the row picker; when there are none the row says nothing." },
    { page: "Enrollments", title: "Choosing start and end dates", text: "Dates are on the 1st of a month. Start: the 1st of the month of the person's first class (created 29 Dec, first class in January: 01/01). End for someone who stopped: the 1st of the month after their last present attendance in that service. A teacher's enrollment ends with the last student of the batch. No-show enrollment (created, never attended): start the 1st and end the 2nd of the month it was created in. If the person may return soon, pause instead of ending. Coming back later: keep the old enrollment and make a new one with the new start date. Find creation dates in the Audit Log and classes in the attendance records. Full guide: Docs, Enrollments." },
    { page: "Classic UI", title: "Discontinued", text: "The classic UI is discontinued (5 Dec 2026). It gets no new features and shows a notice on every classic dashboard. Nothing is deleted yet and no end date is set. All new work is in the new UI. Details: docs/classic-ui-discontinued.md in the repository." },
    { page: "Documentation", title: "This page", text: "Only Management can open the documentation page for now. Later each role opens it and sees only its own section." },
  ],
};

/** The sections one person may read: their own role, or every role for Management. */
export function docsFor(role: string): { role: DocRole; entries: DocEntry[] }[] {
  const all = (Object.keys(DOCS) as DocRole[]).map((r) => ({ role: r, entries: DOCS[r] }));
  if (role === "Management") return all;
  return all.filter((s) => s.role === role);
}
