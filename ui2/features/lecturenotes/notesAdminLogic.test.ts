import { describe, expect, it } from "vitest";
import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";
import { chaptersFor } from "@/lib/dcNotesChapters.js";
import { chapterNoteRows, curriculumOf, gapSubjects, isLectureNote, noteTotals, serviceOnlySubjects, splitSubject, subjectNoteRows } from "./notesAdminLogic";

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
    expect(s.find((x) => x.course === "Physics 0625")).toMatchObject({ chapters: 3, withNotes: 2, notes: 5, text: "2 of 3 chapters have notes", status: "Has notes" });
    expect(s.find((x) => x.curriculum === "A Level")).toMatchObject({ chapters: 1, withNotes: 0, text: "0 of 1 chapters have notes", status: "No notes yet" });
  });
  it("gives the card totals", () => {
    expect(noteTotals(notes, chapters)).toEqual({ notes: 5, chapters: 4, withNotes: 2, withoutNotes: 2, subjects: 2, subjectsWithNotes: 1 });
    expect(noteTotals([], [])).toEqual({ notes: 0, chapters: 0, withNotes: 0, withoutNotes: 0, subjects: 0, subjectsWithNotes: 0 });
  });
  it("lists EVERY subject, also the ones with no notes at all (the real syllabus has 36)", () => {
    const real = chaptersFor(null) as DcChapter[];
    const rows = subjectNoteRows(chapterNoteRows([], real));
    expect(rows).toHaveLength(36);
    expect(rows.every((r) => r.status === "No notes yet" && r.chapters > 0 && r.withNotes === 0)).toBe(true);
    expect(rows[0]!.curriculum).toBe("IGCSE");
    expect(rows.filter((r) => r.curriculum === "A Level").length).toBeGreaterThan(5);
    expect(noteTotals([], real).subjects).toBe(36);
  });
  it("gives a subject with no syllabus entry (a service only) its own row, flagged as having no notes", () => {
    const extra = serviceOnlySubjects([{ Course: "IGCSE", SubjectName: "Physics" }, { Course: "SAT", SubjectName: "Maths" }, { Course: "AS Level", SubjectName: "Mathematics: Pure 1" }, { Course: "Qudrat", SubjectName: "Quantitative" }, { Course: "SAT", SubjectName: "Maths" }], chapters);
    expect(extra).toEqual([{ curriculum: "SAT", course: "Maths" }, { curriculum: "A Level", course: "Mathematics" }, { curriculum: "Qudrat", course: "Quantitative" }]);
    const rows = subjectNoteRows(chapterNoteRows(notes, chapters), extra);
    expect(rows.map((r) => `${r.curriculum}:${r.course}`)).toEqual(["IGCSE:Physics 0625", "A Level:Mathematics", "A Level:Physics 9702", "Qudrat:Quantitative", "SAT:Maths"]);
    expect(rows.find((r) => r.course === "Maths")).toMatchObject({ status: "No notes yet", chapters: 0, text: "No syllabus chapters listed" });
    expect(curriculumOf("A2 Level")).toBe("A Level");
  });
  it("a lecture note is a whiteboard export: kind empty or DC Notes, nothing else", () => {
    expect([undefined, "", " ", "DC Notes"].every((kind) => isLectureNote({ kind }))).toBe(true);
    expect(["ZNotes", "Revision guides", "Other", "Example candidate responses"].some((kind) => isLectureNote({ kind }))).toBe(false);
  });
  it("the gaps view lists only subjects with a lecture note, with their chapters that have none, in chapter order", () => {
    const g = gapSubjects(subjectNoteRows(chapterNoteRows(notes, chapters)));
    expect(g.map((x) => x.row.course)).toEqual(["Physics 0625"]);
    expect(g[0]!.missing.map((r) => [r.no, r.chapter])).toEqual([["7", "Light"]]);
    const none = gapSubjects(subjectNoteRows(chapterNoteRows([], chapters)));
    expect(none).toEqual([]);
  });
});
