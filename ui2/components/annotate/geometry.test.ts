import { describe, expect, it } from "vitest";
import { eraseAt, eraserRadiusPx, hitMark, insideText, moveRect, resizeRect, segmentDistance, textAt, tidyPoints, toFraction, toPixel } from "./geometry";
import type { InkMark, Mark, TextMark } from "./model";

const pen = (id: number, pts: [number, number][]): InkMark => ({ id, kind: "pen", colour: "navy", width: 2, pts: pts.map(([x, y]) => ({ x, y })) });
const text = (id: number, x: number, y: number, w: number, h: number): TextMark => ({ id, kind: "text", colour: "navy", x, y, w, h, text: "hi", size: 14 });

describe("toFraction and toPixel", () => {
  const rect = { left: 100, top: 50, width: 400, height: 800 };
  it("turns a pointer into fractions and clamps to the surface", () => {
    expect(toFraction(300, 450, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(toFraction(0, 9999, rect)).toEqual({ x: 0, y: 1 });
    expect(toFraction(1, 1, { left: 0, top: 0, width: 0, height: 10 })).toBeNull();
  });
  it("gives the same spot at every size", () => {
    expect(toPixel({ x: 0.25, y: 0.5 }, 400, 800)).toEqual({ x: 100, y: 400 });
    expect(toPixel({ x: 0.25, y: 0.5 }, 800, 1600)).toEqual({ x: 200, y: 800 });
  });
});

describe("tidyPoints", () => {
  it("rounds to four decimals and drops near-duplicates but keeps a single tap", () => {
    expect(tidyPoints([{ x: 0.123456, y: 0.5 }, { x: 0.12348, y: 0.50001 }, { x: 0.4, y: 0.4 }])).toEqual([{ x: 0.1235, y: 0.5 }, { x: 0.4, y: 0.4 }]);
    expect(tidyPoints([{ x: 0.3, y: 0.3 }])).toEqual([{ x: 0.3, y: 0.3 }]);
    expect(tidyPoints([])).toEqual([]);
  });
});

describe("segmentDistance", () => {
  it("measures to the segment, to its ends beyond it, and to a point-segment", () => {
    expect(segmentDistance(5, 3, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(segmentDistance(13, 4, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(segmentDistance(3, 4, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
  });
});

describe("eraserRadiusPx", () => {
  it("is 10 px on a small surface and grows with a wide one", () => {
    expect(eraserRadiusPx(400)).toBe(10);
    expect(eraserRadiusPx(2000)).toBe(30);
  });
});

describe("insideText", () => {
  const t = text(1, 0.2, 0.2, 0.4, 0.2);
  it("is true inside, false outside, and the slack widens it", () => {
    expect(insideText(t, { x: 0.3, y: 0.3 }, 1000, 1000)).toBe(true);
    expect(insideText(t, { x: 0.65, y: 0.3 }, 1000, 1000)).toBe(false);
    expect(insideText(t, { x: 0.65, y: 0.3 }, 1000, 1000, 60)).toBe(true);
  });
});

describe("hitMark", () => {
  it("touches a pen line along its path, not away from it", () => {
    const m = pen(1, [[0.1, 0.5], [0.9, 0.5]]);
    expect(hitMark(m, { x: 0.5, y: 0.51 }, 1000, 1000, 15)).toBe(true);
    expect(hitMark(m, { x: 0.5, y: 0.6 }, 1000, 1000, 15)).toBe(false);
  });
  it("touches a single-tap dot only near it", () => {
    const m = pen(1, [[0.5, 0.5]]);
    expect(hitMark(m, { x: 0.505, y: 0.5 }, 1000, 1000, 10)).toBe(true);
    expect(hitMark(m, { x: 0.6, y: 0.5 }, 1000, 1000, 10)).toBe(false);
  });
  it("touches a box on its edges, not in the middle", () => {
    const m: InkMark = { id: 1, kind: "box", colour: "red", width: 2, pts: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }] };
    expect(hitMark(m, { x: 0.5, y: 0.2 }, 1000, 1000, 10)).toBe(true);
    expect(hitMark(m, { x: 0.8, y: 0.5 }, 1000, 1000, 10)).toBe(true);
    expect(hitMark(m, { x: 0.5, y: 0.5 }, 1000, 1000, 10)).toBe(false);
  });
  it("touches an arrow along its line", () => {
    const m: InkMark = { id: 1, kind: "arrow", colour: "red", width: 2, pts: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }] };
    expect(hitMark(m, { x: 0.5, y: 0.5 }, 1000, 1000, 10)).toBe(true);
    expect(hitMark(m, { x: 0.9, y: 0.1 }, 1000, 1000, 10)).toBe(false);
  });
  it("touches a text box anywhere inside it", () => {
    const m = text(1, 0.2, 0.2, 0.4, 0.2);
    expect(hitMark(m, { x: 0.4, y: 0.3 }, 1000, 1000, 5)).toBe(true);
    expect(hitMark(m, { x: 0.9, y: 0.9 }, 1000, 1000, 5)).toBe(false);
  });
  it("an ink mark with no points is never hit", () => {
    expect(hitMark({ id: 1, kind: "pen", colour: "navy", width: 1, pts: [] }, { x: 0, y: 0 }, 100, 100, 50)).toBe(false);
  });
});

describe("eraseAt", () => {
  const a = pen(1, [[0.1, 0.1], [0.2, 0.1]]);
  const b = pen(2, [[0.8, 0.8], [0.9, 0.8]]);
  it("removes only the marks the eraser touches", () => {
    const out = eraseAt([a, b], { x: 0.15, y: 0.1 }, 1000, 1000);
    expect(out.map((m) => m.id)).toEqual([2]);
  });
  it("gives back the same array when nothing is touched", () => {
    const list: readonly Mark[] = [a, b];
    expect(eraseAt(list, { x: 0.5, y: 0.5 }, 1000, 1000)).toBe(list);
  });
  it("removes a text box it touches", () => {
    expect(eraseAt([text(3, 0.4, 0.4, 0.2, 0.1)], { x: 0.5, y: 0.45 }, 1000, 1000)).toEqual([]);
  });
});

describe("textAt", () => {
  it("finds the last drawn text box under the point, and ignores ink", () => {
    const low = text(1, 0.1, 0.1, 0.5, 0.5), top = text(2, 0.2, 0.2, 0.2, 0.2);
    expect(textAt([low, top], { x: 0.3, y: 0.3 }, 1000, 1000)?.id).toBe(2);
    expect(textAt([low, top], { x: 0.55, y: 0.55 }, 1000, 1000)?.id).toBe(1);
    expect(textAt([pen(3, [[0.3, 0.3]])], { x: 0.3, y: 0.3 }, 1000, 1000)).toBeNull();
    expect(textAt([low], { x: 0.9, y: 0.9 }, 1000, 1000)).toBeNull();
  });
});

describe("moveRect and resizeRect", () => {
  const r = { x: 0.2, y: 0.2, w: 0.3, h: 0.1 };
  it("moveRect shifts the box and keeps it inside the surface", () => {
    expect(moveRect(r, 0.1, 0.1)).toMatchObject({ x: expect.closeTo(0.3, 9), y: expect.closeTo(0.3, 9) });
    expect(moveRect(r, 5, 5)).toMatchObject({ x: 0.7, y: 0.9 });
    expect(moveRect(r, -5, -5)).toMatchObject({ x: 0, y: 0 });
  });
  it("resizeRect drags the bottom-right corner, keeps a minimum size and stays inside", () => {
    expect(resizeRect(r, 0.8, 0.5)).toMatchObject({ x: 0.2, y: 0.2, w: expect.closeTo(0.6, 6), h: expect.closeTo(0.3, 6) });
    expect(resizeRect(r, 0.21, 0.21)).toMatchObject({ w: 0.04, h: 0.04 });
    expect(resizeRect(r, 9, 9)).toMatchObject({ w: 0.8, h: 0.8 });
  });
});
