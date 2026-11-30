import { describe, expect, it } from "vitest";
import { drawKey, parseStrokes, toPixels } from "./drawStore";

describe("syllabus drawing store", () => {
  it("keeps one drawing per person, booklet and picture", () => {
    expect(drawKey("STU-1", "phys.json", "images/a.png")).toBe("u2.syl.draw:STU-1:phys.json:images/a.png");
    expect(drawKey("STU-2", "phys.json", "images/a.png")).not.toBe(drawKey("STU-1", "phys.json", "images/a.png"));
  });
  it("drops anything that is not a proper mark", () => {
    const good = { tool: "highlight", color: "red", points: [{ x: 0.5, y: 0.25 }] };
    expect(parseStrokes(JSON.stringify([good, { tool: "spray", color: "red", points: [{ x: 1, y: 1 }] }, { tool: "pen", color: "red", points: [] }, null]))).toEqual([good]);
    expect(parseStrokes("not json")).toEqual([]);
    expect(parseStrokes(null)).toEqual([]);
  });
  it("scales a mark with the picture", () => {
    expect(toPixels({ tool: "pen", color: "red", points: [{ x: 0.5, y: 0.25 }] }, 800, 400).points).toEqual([{ x: 400, y: 100 }]);
  });
});
