import { describe, expect, it } from "vitest";
import { buildIndex, search } from "../prototypes/mcq-digitizer/searchIndex.mjs";
import { indexFromEntries } from "./solverSearch.js";

const entry = (id: string, text: string, subject = "Physics") => ({ id, text, also: "CAIE IGCSE Physics Ch1", qpId: id.split(":")[0], msId: "ms1", board: "IGCSE", subject, component: "Theory", questionNumber: "1", title: "T" });
const entries = [
  entry("a:1", "A student measures the speed of a trolley down a ramp using a stopwatch and a metre rule."),
  entry("b:1", "Calculate the upper bound of the area of a rectangle measured to the nearest centimetre.", "Mathematics"),
  entry("c:1", "Describe how photosynthesis stores energy in a green leaf during the day.", "Biology"),
];

describe("question search on the website (TKT-0455)", () => {
  it("builds the same index the PC service builds, so the same words give the same hits", () => {
    const mine = search(indexFromEntries(entries), "upper bound area", { limit: 5 });
    const theirs = search(buildIndex(entries), "upper bound area", { limit: 5 });
    expect(mine).toEqual(theirs);
    expect(mine.results[0].id).toBe("b:1");
  });
  it("finds a word typed only in part (the last word is matched by prefix)", () => {
    expect(search(indexFromEntries(entries), "photosyn", { limit: 5 }).results[0].id).toBe("c:1");
  });
  it("an empty or missing file gives an empty index, never a crash", () => {
    expect(indexFromEntries(null).docs).toHaveLength(0);
  });
});
