import { describe, expect, it } from "vitest";
import { MARGIN, MAX_SIDE_PX, PAGE_ASPECT, fitSize, forgetInk, hasSavedInk, hashMarks, inkBounds, inkDocKey, pagesKey, sheetHeight } from "./handwritingExport";
import type { Mark } from "@/ui2/components/annotate/model";

const pen = (id: number, pts: [number, number][]): Mark => ({ id, kind: "pen", colour: "navy", width: 2, pts: pts.map(([x, y]) => ({ x, y })) });
const text: Mark = { id: 9, kind: "text", colour: "navy", x: 0.5, y: 0.5, w: 0.2, h: 0.1, text: "hi", size: 14 };

describe("inkBounds", () => {
  it("is null for no marks", () => { expect(inkBounds([])).toBeNull(); });
  it("reaches the outer points of every stroke and grows by the margin", () => {
    const b = inkBounds([pen(1, [[0.2, 0.3], [0.4, 0.35]]), pen(2, [[0.1, 0.5], [0.3, 0.6]])])!;
    expect(b.x0).toBeCloseTo(0.1 - MARGIN); expect(b.x1).toBeCloseTo(0.4 + MARGIN);
    expect(b.y0).toBeCloseTo(0.3 - MARGIN); expect(b.y1).toBeCloseTo(0.6 + MARGIN);
  });
  it("stays inside the sheet", () => {
    expect(inkBounds([pen(1, [[0, 0], [1, 1]])])).toEqual({ x0: 0, y0: 0, x1: 1, y1: 1 });
  });
  it("counts a text box", () => {
    const b = inkBounds([text], 0)!;
    expect([b.x0, b.y0, b.x1, b.y1]).toEqual([0.5, 0.5, expect.closeTo(0.7), expect.closeTo(0.6)]);
  });
});

describe("fitSize", () => {
  it("keeps a small picture as it is and scales a big one to the longest side", () => {
    expect(fitSize(800, 400)).toEqual({ w: 800, h: 400 });
    expect(fitSize(3200, 1600)).toEqual({ w: MAX_SIDE_PX, h: MAX_SIDE_PX / 2 });
    expect(fitSize(1000, 4000, 1000)).toEqual({ w: 250, h: 1000 });
    expect(fitSize(0, 0)).toEqual({ w: 1, h: 1 });
  });
});

describe("hashMarks", () => {
  it("is the same for the same drawing and differs when a point, a colour, a mark or the count changes", () => {
    const a = [pen(1, [[0.1, 0.1], [0.2, 0.2]])];
    expect(hashMarks(a)).toBe(hashMarks([pen(1, [[0.1, 0.1], [0.2, 0.2]])]));
    expect(hashMarks(a)).not.toBe(hashMarks([pen(1, [[0.1, 0.1], [0.2, 0.21]])]));
    expect(hashMarks(a)).not.toBe(hashMarks([{ ...(a[0] as Mark), colour: "red" } as Mark]));
    expect(hashMarks(a)).not.toBe(hashMarks([...a, pen(2, [[0.5, 0.5]])]));
    expect(hashMarks([])).toMatch(/^0-/);
  });
});

describe("sheet and keys", () => {
  it("is one page of 6:5 per page", () => {
    expect(PAGE_ASPECT).toBeCloseTo(6 / 5);
    expect(sheetHeight(300, 1)).toBe(360);
    expect(sheetHeight(300, 3)).toBe(1080);
  });
  it("names the ink per person, paper and question", () => {
    expect(inkDocKey("STU-1", "p1", "2")).toBe("solver-hw:STU-1:p1:2");
    expect(pagesKey("k")).toBe("k:pages");
  });
});

describe("saved ink on this device", () => {
  const mem = (data: Record<string, string>) => ({ getItem: (k: string) => data[k] ?? null, removeItem: (k: string) => { delete data[k]; } });
  const saved = (scopes: object) => JSON.stringify({ v: 1, scopes });
  it("is found only when the sheet scope has marks", () => {
    const kv = mem({ "u2annot:a": saved({ sheet: [{ id: 1 }] }), "u2annot:b": saved({}), "u2annot:c": saved({ sheet: [] }), "u2annot:d": "not json" });
    expect(hasSavedInk("a", kv)).toBe(true);
    for (const k of ["b", "c", "d", "none"]) expect(hasSavedInk(k, kv)).toBe(false);
    expect(hasSavedInk("a", null)).toBe(false);
  });
  it("is forgotten with its page count", () => {
    const data: Record<string, string> = { "u2annot:a": "x", "a:pages": "2", "u2annot:keep": "y" };
    forgetInk(["a"], mem(data));
    expect(Object.keys(data)).toEqual(["u2annot:keep"]);
  });
});
