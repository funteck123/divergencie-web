import { describe, expect, it } from "vitest";
import type { SubjectGroup } from "./resourceLogic";
import { levelOf, shortComponent, searchRows, subjectList } from "./studyDevLogic";

const note = { id: "n", title: "t", subject: "s", chapter: "", chapterNo: 1, pages: 1, updated: 1 };
const groups: SubjectGroup[] = [
  ["IGCSE Physics 0625", [{ key: "p1", label: "1 Motion", notes: [note, note], missing: false }, { key: "p2", label: "2 Heat", notes: [], missing: true }]],
  ["AS and A Level Biology 9700", [{ key: "b1", label: "1 Cells", notes: [], missing: true }]],
];

describe("study resources on trial", () => {
  it("counts each subject and lists them A to Z by the short name", () => {
    expect(subjectList(groups)).toEqual([
      { name: "AS and A Level Biology 9700", short: "Biology 9700", notes: 0, chapters: 1, withNotes: 0 },
      { name: "IGCSE Physics 0625", short: "Physics 0625", notes: 2, chapters: 2, withNotes: 1 },
    ]);
  });
  it("sorts subjects into levels", () => expect(["IGCSE ICT 0417", "A Level Mathematics 9709", "Literature in English"].map(levelOf)).toEqual(["IGCSE", "A Level", "Other"]));
  it("search keeps only chapters with a match", () => expect(searchRows(groups).map((h) => h.key)).toEqual(["p1"]));
  it("shortens a component for the table column", () => expect(["ZNotes: Alternative to Practical", "ZNotes: Theory", "Sample Response: Paper 3: Theory (Core)"].map(shortComponent)).toEqual(["ATP", "Theory", "Paper 3: Theory (Core)"]));
});
