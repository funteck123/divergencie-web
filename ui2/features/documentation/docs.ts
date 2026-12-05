/**
 * TKT-0510 (owner, 5 Dec 2026): explanations do not sit on the pages. They live here, one section per role. For now only Management can open the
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
    { page: "Study Resources", title: "DC Study Resources", text: "Notes and guides from DivergenCIE, by subject and chapter. Each one opens in the DC Whiteboard as your own copy, so you can write on it. You see only the subjects you are enrolled in." },
  ],
  Teacher: [
    { page: "My Schedule", title: "Sessions", text: "Your sessions show with your title and last name, for example Mr or Ms. Open a session to see its students and mark attendance." },
  ],
  Parent: [
    { page: "My Info", title: "My Info", text: "Your details and your child's links are on one page. Region and Links sit in their own strip." },
  ],
  Management: [
    { page: "Pipeline", title: "Pending Requests", text: "Pending Requests is a table, like Accounts. Open slots show in the row picker; when there are none the row says nothing." },
    { page: "Documentation", title: "This page", text: "Only Management can open the documentation page for now. Later each role opens it and sees only its own section." },
  ],
};

/** The sections one person may read: their own role, or every role for Management. */
export function docsFor(role: string): { role: DocRole; entries: DocEntry[] }[] {
  const all = (Object.keys(DOCS) as DocRole[]).map((r) => ({ role: r, entries: DOCS[r] }));
  if (role === "Management") return all;
  return all.filter((s) => s.role === role);
}
