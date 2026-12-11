import { describe, expect, it } from "vitest";
import { savedTitles, subjectMeta, titlesFromLibrary } from "./solverGradingMeta.js";

const LIB = { IGCSE: { Physics: { "Paper 4: Theory (Extended)": [{ qpId: "Q1", title: "T1" }, { title: "no id" }], "Paper 3": [] }, Maths: { P1: [{ qpId: "Q2", title: "T2" }] } }, "A Levels": { Bio: { P1: null } } };

describe("subjectMeta", () => {
  it("has board, subject and mcqComponent, null when a subject has none", () => {
    const m = subjectMeta() as Record<string, Record<string, { mcqComponent: string | null }>>;
    expect(m.IGCSE.Physics).toEqual({ mcqComponent: "Paper 2: Multiple Choice (Extended)" });
    const all = Object.values(m).flatMap((b) => Object.values(b));
    expect(all.length).toBeGreaterThanOrEqual(20);
    expect(all.every((e) => e.mcqComponent === null || typeof e.mcqComponent === "string")).toBe(true);
    expect(all.some((e) => e.mcqComponent === null)).toBe(true);
  });
});

describe("titlesFromLibrary", () => {
  it("flattens to titles and 'board subject', skipping papers without an id and odd values", () => {
    expect(titlesFromLibrary(LIB)).toEqual({ titles: { Q1: "T1", Q2: "T2" }, subjects: { Q1: "IGCSE Physics", Q2: "IGCSE Maths" } });
    expect(titlesFromLibrary(null)).toEqual({ titles: {}, subjects: {} });
  });
});

describe("savedTitles", () => {
  it("uses the saved library and adds papers only the dataset index knows", async () => {
    const r = await savedTitles({ loadLibrary: async () => LIB, loadIndex: async () => ({ Q1: { title: "other", board: "x", subject: "y" }, Q9: { title: "T9", board: "IGCSE", subject: "Chemistry" }, Q8: { board: "b" } }) });
    expect(r).toEqual({ titles: { Q1: "T1", Q2: "T2", Q9: "T9" }, subjects: { Q1: "IGCSE Physics", Q2: "IGCSE Maths", Q9: "IGCSE Chemistry" } });
  });
  it("still answers from the saved library when the dataset cannot be read", async () => {
    const r = await savedTitles({ loadLibrary: async () => LIB, loadIndex: async () => { throw new Error("no token"); } });
    expect(Object.keys(r!.titles)).toEqual(["Q1", "Q2"]);
  });
  it("answers from the dataset alone when there is no saved library", async () => {
    const r = await savedTitles({ loadLibrary: async () => null, loadIndex: async () => ({ Q9: { title: "T9", board: "IGCSE", subject: "Chemistry" } }) });
    expect(r!.titles).toEqual({ Q9: "T9" });
  });
  it("returns null when neither source gives anything", async () => {
    expect(await savedTitles({ loadLibrary: async () => { throw new Error("x"); }, loadIndex: async () => { throw new Error("y"); } })).toBeNull();
  });
});
