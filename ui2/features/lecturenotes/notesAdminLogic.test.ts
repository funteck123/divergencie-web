import { describe, expect, it } from "vitest";
import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";
import { chapterNoteRows, noteTotals, splitSubject, subjectNoteRows } from "./notesAdminLogic";

const ch = (subject: string, chapter: string, title: string, scope: string): DcChapter => ({ scope, subject, chapter, title });
const chapters = [ch("IGCSE Physics 0625", "5", "Thermal physics", "igcse physics"), ch("IGCSE Physics 0625", "6", "Waves", "igcse physics"), ch("IGCSE Physics 0625", "7", "Light", "igcse physics"), ch("A Level Physics 9702", "1", "Kinematics", "a levels physics")];
const note = (id: string, subject: string, no: number | null, over: Partial<DcNote> = {}): DcNote => ({ id, title: id, subject, chapter: no ? `${no} x` : "", chapterNo: no, pages: 2, updated: 1, ...over });
const notes = [note("n1", "IGCSE Physics 0625", 5), note("n2", "IGCSE Physics 0625", 5), note("n3", "IGCSE Physics 0625", 5), note("w1", "IGCSE Physics 0625", 6), note("x", "IGCSE Physics 0625", 99)];

describe("lecture notes dashboard", () => {
  it("splits a subject into curriculum and course", () => {
    expect(splitSubject("IGCSE Physics 0625")).toEqual({ curriculum: "IGCSE", course: "Physics 0625" });
    expect(splitSubject("A Level Physics 9702")).toEqual({ curriculum: "A Level", course: "Physics 9702" });
    expect(splitSubject("Latin")).toEqual({ curriculum: "—", course: "Latin" });
  });
  it("counts notes per chapter, with the chapters that have none at 0, in syllabus order", () => {
    const rows = chapterNoteRows(notes, chapters);
    const phys = rows.filter((r) => r.course === "Physics 0625" && r.curriculum === "IGCSE");
    expect(phys.map((r) => [r.no, r.chapter, r.notes])).toEqual([["5", "Thermal physics", 3], ["6", "Waves", 1], ["7", "Light", 0], ["", "Notes that fit no syllabus chapter", 1]]);
    expect(phys[0]!.titles).toEqual(["n1", "n2", "n3"]);
    expect(phys.map((r) => r.inSyllabus)).toEqual([true, true, true, false]);
  });
  it("sums chapters with notes per subject, ignoring the unmatched row", () => {
    const s = subjectNoteRows(chapterNoteRows(notes, chapters));
    expect(s.find((x) => x.course === "Physics 0625")).toMatchObject({ chapters: 3, withNotes: 2, notes: 5, text: "2 of 3 chapters" });
    expect(s.find((x) => x.curriculum === "A Level")).toMatchObject({ chapters: 1, withNotes: 0, text: "0 of 1 chapters" });
  });
  it("gives the card totals", () => {
    expect(noteTotals(notes, chapters)).toEqual({ notes: 5, chapters: 4, withNotes: 2, withoutNotes: 2, subjects: 2, subjectsWithNotes: 1, pages: 10 });
    expect(noteTotals([], [])).toEqual({ notes: 0, chapters: 0, withNotes: 0, withoutNotes: 0, subjects: 0, subjectsWithNotes: 0, pages: 0 });
  });
});
