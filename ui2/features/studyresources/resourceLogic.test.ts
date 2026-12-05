import { describe, expect, it } from "vitest";
import type { DcChapter, DcNote } from "@/ui2/queries/dcnotes";
import { countChapters, mergeResources } from "./resourceLogic";

const ch = (subject: string, chapter: string, title: string, scope = "igcse biology"): DcChapter => ({ scope, subject, chapter, title });
const chapters = [ch("IGCSE Biology 0610", "1", "Cells"), ch("IGCSE Biology 0610", "2", "Enzymes"), ch("IGCSE Biology 0610", "10", "Nutrition"), ch("IGCSE Chemistry 0620", "1", "States", "igcse chemistry")];
const note = (id: string, subject: string, chapterNo: number | null, over: Partial<DcNote> = {}): DcNote => ({ id, title: id, subject, chapter: chapterNo ? `${chapterNo} x` : "", chapterNo, pages: 1, updated: 1, ...over });

describe("study resources merge (TKT-0449)", () => {
  it("lists every chapter in syllabus order and marks the ones without notes", () => {
    const g = mergeResources([note("n2", "IGCSE Biology 0610", 2)], chapters);
    expect(g.map(([s]) => s)).toEqual(["IGCSE Biology 0610", "IGCSE Chemistry 0620"]);
    expect(g[0]![1].map((r) => [r.label, r.missing])).toEqual([["1 Cells", true], ["2 Enzymes", false], ["10 Nutrition", true]]);
    expect(countChapters(g)).toEqual({ total: 4, withNotes: 1 });
  });
  it("joins a note by scope when its subject text differs, and files an unmatched chapter under Other", () => {
    const g = mergeResources([note("a", "Biology notes", 1, { scope: "igcse biology" }), note("b", "Biology notes", 99, { scope: "igcse biology" })], chapters);
    const bio = g.find(([s]) => s === "IGCSE Biology 0610")![1];
    expect(bio[0]!.notes.map((n) => n.id)).toEqual(["a"]);
    expect(bio.at(-1)).toMatchObject({ label: "Other", missing: false });
    expect(g.some(([s]) => s === "Biology notes")).toBe(false);
  });
  it("keeps a note of an unknown subject in a subject of its own", () => {
    const g = mergeResources([note("z", "Latin", 3)], chapters);
    expect(g.find(([s]) => s === "Latin")![1]).toHaveLength(1);
  });
  it("hides chapters without a match while searching or filtering", () => {
    const notes = [note("acids", "IGCSE Biology 0610", 2), note("zn", "IGCSE Biology 0610", 1, { kind: "ZNotes" })];
    expect(mergeResources(notes, chapters, { find: "acids" }).flatMap(([, r]) => r.map((x) => x.label))).toEqual(["2 Enzymes"]);
    expect(mergeResources(notes, chapters, { kind: "ZNotes" }).flatMap(([, r]) => r.map((x) => x.label))).toEqual(["1 Cells"]);
    expect(mergeResources(notes, chapters, { find: "nothing" })).toEqual([]);
  });
  it("matches a lettered chapter by the first word of the note's chapter text", () => {
    const g = mergeResources([note("b1", "IGCSE Combined 0653", null, { chapter: "B1 Cells" })], [ch("IGCSE Combined 0653", "B1", "Cells", "igcse combined")]);
    expect(g[0]![1][0]).toMatchObject({ missing: false });
  });
});
