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

import { strokeTouched } from "./drawStore";
describe("eraser (TKT-0555/0556)", () => {
  const pen = { tool: "pen" as const, color: "--u2-color-error", points: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }] };
  const box = { tool: "box" as const, color: "--u2-color-error", points: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.6 }] };
  it("touches a pen line along its path, not away from it", () => {
    expect(strokeTouched(pen, 0.5, 0.5, 1000, 500, 12)).toBe(true);
    expect(strokeTouched(pen, 0.5, 0.56, 1000, 500, 12)).toBe(false);
  });
  it("touches a box on its edges but not in its middle", () => {
    expect(strokeTouched(box, 0.5, 0.2, 1000, 500, 12)).toBe(true);
    expect(strokeTouched(box, 0.5, 0.4, 1000, 500, 12)).toBe(false);
  });
  it("measures in pixels, so a wide picture and a tall one behave the same", () => {
    expect(strokeTouched(pen, 0.5, 0.52, 1000, 500, 12)).toBe(true);
    expect(strokeTouched(pen, 0.5, 0.52, 1000, 5000, 12)).toBe(false);
  });
});
