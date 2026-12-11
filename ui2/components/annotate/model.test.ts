import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_SIZE, clampSize, countMarks, isInk, isText, lineWidthPx, newText, nextId, parsePx, type AnnotDoc, type Mark } from "./model";

const ink = (id: number): Mark => ({ id, kind: "pen", colour: "navy", width: 2, pts: [{ x: 0.1, y: 0.1 }] });

describe("model helpers", () => {
  it("lineWidthPx scales with the surface, never thinner than the minimum, and the highlighter is 4 times wider", () => {
    expect(lineWidthPx("pen", 2, 1000)).toBe(5);
    expect(lineWidthPx("pen", 1, 100)).toBe(1.5);
    expect(lineWidthPx("highlight", 2, 1000)).toBe(20);
    expect(lineWidthPx("pen", 3, 1000)).toBe(10);
  });
  it("parsePx reads css pixel values and falls back on anything else", () => {
    expect(parsePx("14px", 1)).toBe(14);
    expect(parsePx(" 13 ", 1)).toBe(13);
    expect(parsePx("", 14)).toBe(14);
    expect(parsePx("abc", 14)).toBe(14);
    expect(parsePx(null, 9)).toBe(9);
    expect(parsePx("0px", 9)).toBe(9);
  });
  it("clampSize keeps text between 8 and 72 and whole", () => {
    expect(clampSize(2)).toBe(8);
    expect(clampSize(500)).toBe(72);
    expect(clampSize(13.6)).toBe(14);
  });
  it("nextId is one more than the biggest id in any scope", () => {
    expect(nextId({})).toBe(1);
    expect(nextId({ "1": [ink(3)], "2": [ink(7), ink(2)] })).toBe(8);
  });
  it("countMarks adds the marks of every scope", () => {
    const d: AnnotDoc = { "1": [ink(1), ink(2)], "4": [ink(3)] };
    expect(countMarks(d)).toBe(3);
    expect(countMarks({})).toBe(0);
  });
  it("isInk and isText tell the two kinds apart", () => {
    const t: Mark = { id: 1, kind: "text", colour: "red", x: 0, y: 0, w: 0.2, h: 0.1, text: "a", size: 14 };
    expect(isText(t)).toBe(true);
    expect(isInk(t)).toBe(false);
    expect(isInk(ink(1))).toBe(true);
    expect(isText(ink(1))).toBe(false);
  });
  it("newText starts at the click, inside the surface, with the default size and no text", () => {
    const t = newText(0.2, 0.3, "red", DEFAULT_TEXT_SIZE, 800, 600);
    expect(t).toMatchObject({ kind: "text", colour: "red", x: 0.2, y: 0.3, w: 0.3, text: "", size: 14 });
    expect(t.h).toBeGreaterThan(0.05);
    const edge = newText(0.99, 0.99, "navy", 14, 800, 600);
    expect(edge.x + edge.w).toBeLessThanOrEqual(1);
    expect(edge.y + edge.h).toBeLessThanOrEqual(1);
  });
});
