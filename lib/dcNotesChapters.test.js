import { describe, expect, it } from "vitest";
import { chaptersFor } from "./dcNotesChapters.js";

describe("chaptersFor (TKT-0449)", () => {
  it("gives Management every subject, once per chapter number, without number-only titles", () => {
    const all = chaptersFor(null);
    expect(all.length).toBeGreaterThan(300);
    expect(all.every((c) => c.title !== c.chapter)).toBe(true);
    expect(new Set(all.map((c) => `${c.subject}|${c.chapter}`)).size).toBe(all.length);
  });
  it("gives a student only the subjects of their scope keys", () => {
    const some = chaptersFor(new Set(["igcse biology"]));
    expect(some.length).toBeGreaterThan(5);
    expect(new Set(some.map((c) => c.subject))).toEqual(new Set(["IGCSE Biology 0610"]));
    expect(chaptersFor(new Set())).toEqual([]);
  });
  it("joins the A Level boards under one key", () => {
    expect(new Set(chaptersFor(new Set(["a levels physics"])).map((c) => c.subject))).toEqual(new Set(["A Level Physics 9702"]));
  });
});
