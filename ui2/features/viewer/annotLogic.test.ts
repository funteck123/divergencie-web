import { describe, expect, it } from "vitest";
import { annReduce, type AnnState, addStroke, capToBytes, clearPage, countStrokes, docKey, eraseAt, hitStroke, loadAnnotations, MAX_UNDO, nextId, pageFraction, parseSaved, remember, saveAnnotations, serialize, strokeWidthPx, tidyPoints, toBox, undo, type Annotations, type Stroke } from "./annotLogic";

const stroke = (id: number, pts: number[], kind: Stroke["kind"] = "pen"): Stroke => ({ id, kind, colour: "navy", width: 2, pts });

describe("point scaling", () => {
  it("turns a pointer into page fractions and clamps to the page", () => {
    const rect = { left: 100, top: 50, width: 400, height: 800 };
    expect(pageFraction(300, 450, rect)).toEqual([0.5, 0.5]);
    expect(pageFraction(0, 9999, rect)).toEqual([0, 1]);
    expect(pageFraction(10, 10, { left: 0, top: 0, width: 0, height: 10 })).toBeNull();
  });
  it("lands on the same spot of the page at every zoom", () => {
    const pts = [0.25, 0.5, 0.75, 0.1];
    expect(toBox(pts, 400, 800)).toEqual([100, 400, 300, 80]);
    expect(toBox(pts, 800, 1600)).toEqual([200, 800, 600, 160]); // twice the zoom: twice the pixels, same fractions
  });
  it("grows the line width with the zoom, and the highlighter is wider", () => {
    expect(strokeWidthPx({ kind: "pen", width: 2 }, 2)).toBe(6);
    expect(strokeWidthPx({ kind: "highlighter", width: 2 }, 1)).toBe(12);
  });
  it("rounds points and drops near-duplicates but keeps a single tap", () => {
    expect(tidyPoints([0.123456, 0.5, 0.12348, 0.50001, 0.4, 0.4])).toEqual([0.1235, 0.5, 0.4, 0.4]);
    expect(tidyPoints([0.3, 0.3])).toEqual([0.3, 0.3]);
  });
});

describe("undo", () => {
  it("steps back through earlier states, newest first", () => {
    const a0: Annotations = {};
    const a1 = addStroke(a0, 1, stroke(1, [0.1, 0.1, 0.2, 0.2]));
    const a2 = clearPage(a1, 1);
    let past = remember(remember([], a0), a1); // changes made: draw (from a0), clear (from a1)
    const first = undo(past)!;
    expect(first.restored).toBe(a1);
    past = first.past;
    expect(undo(past)!.restored).toBe(a0);
    expect(undo([])).toBeNull();
    expect(countStrokes(a2)).toBe(0);
  });
  it("keeps only the last MAX_UNDO states", () => {
    let past: Annotations[] = [];
    for (let i = 0; i < MAX_UNDO + 20; i++) past = remember(past, { 1: [stroke(i + 1, [0.1, 0.1])] });
    expect(past).toHaveLength(MAX_UNDO);
    expect(past[past.length - 1][1][0].id).toBe(MAX_UNDO + 20);
  });
  it("gives a new id above every stored id", () => {
    expect(nextId({})).toBe(1);
    expect(nextId({ 1: [stroke(4, [0, 0])], 3: [stroke(9, [0, 0])] })).toBe(10);
  });
});

describe("eraser", () => {
  const line = stroke(1, [0.1, 0.5, 0.9, 0.5]);
  it("uses the same length across and down (aspect)", () => {
    expect(hitStroke(line, 0.5, 0.51, 0.02, 1)).toBe(true);
    expect(hitStroke(line, 0.5, 0.51, 0.02, 4)).toBe(false);
    expect(hitStroke(line, 0.5, 0.9, 0.02, 1.4)).toBe(false);
  });
  it("hits a single dot", () => {
    expect(hitStroke(stroke(2, [0.3, 0.3]), 0.305, 0.3, 0.02, 1)).toBe(true);
  });
  it("removes only the touched strokes, and the same object comes back when none is touched", () => {
    const a: Annotations = { 1: [line, stroke(2, [0.5, 0.9, 0.6, 0.9])], 2: [stroke(3, [0.5, 0.5, 0.6, 0.5])] };
    const b = eraseAt(a, 1, 0.5, 0.5, 0.02, 1.4);
    expect(b[1].map((s) => s.id)).toEqual([2]);
    expect(b[2]).toBe(a[2]);
    expect(eraseAt(b, 1, 0.1, 0.1, 0.02, 1.4)).toBe(b);
    expect(eraseAt(b, 1, 0.55, 0.9, 0.02, 1.4)[1]).toBeUndefined(); // last stroke gone: the page entry goes too
  });
});

describe("saving", () => {
  it("makes a stable key per document and a different one for another", () => {
    expect(docKey("/api/a.pdf", "Notes")).toBe(docKey("/api/a.pdf", "Notes"));
    expect(docKey("/api/a.pdf", "Notes")).not.toBe(docKey("/api/b.pdf", "Notes"));
    expect(docKey("/api/a.pdf", "Notes")).toMatch(/^u2pdfv-ann:[0-9a-f]{8}$/);
  });
  it("round-trips through a store and ignores junk", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const a: Annotations = { 2: [stroke(1, [0.1, 0.2, 0.3, 0.4])] };
    saveAnnotations(store, "k", a);
    expect(loadAnnotations(store, "k")).toEqual(a);
    saveAnnotations(store, "k", {});
    expect(mem.has("k")).toBe(false);
    expect(parseSaved("{not json")).toEqual({});
    expect(parseSaved(JSON.stringify({ v: 1, pages: { 1: [{ id: 1, kind: "pen", colour: "navy", width: 2, pts: [2, 2] }, { id: 2, kind: "pen", colour: "pink", width: 2, pts: [0.1, 0.1] }] } }))).toEqual({});
  });
  it("never throws when the store is full", () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    expect(() => saveAnnotations(full, "k", { 1: [stroke(1, [0.1, 0.1])] })).not.toThrow();
  });
  it("drops the oldest strokes until the saved text fits the cap", () => {
    const many: Stroke[] = Array.from({ length: 200 }, (_, i) => stroke(i + 1, Array.from({ length: 100 }, (_, j) => (j % 50) / 100)));
    const a: Annotations = { 1: many.slice(0, 100), 2: many.slice(100) };
    const cap = 40_000;
    expect(serialize(a).length).toBeGreaterThan(cap);
    const c = capToBytes(a, cap);
    expect(serialize(c).length).toBeLessThanOrEqual(cap);
    const ids = Object.values(c).flat().map((s) => s.id);
    expect(Math.min(...ids)).toBeGreaterThan(1); // the oldest went first
    expect(ids).toContain(200); // the newest stayed
    expect(capToBytes(a, 1_000_000)).toBe(a);
  });
});

describe("reducer (draw, erase, undo, clear in one run)", () => {
  const draw = (st: AnnState, page: number, pts: number[]) => annReduce(annReduce(st, { type: "begin" }), { type: "stroke", page, stroke: { kind: "pen", colour: "red", width: 1, pts } });
  it("undoes a drawing, an erase and a clear one step at a time", () => {
    let st: AnnState = { marks: {}, past: [] };
    st = draw(st, 1, [0.1, 0.5, 0.9, 0.5]);
    st = draw(st, 1, [0.1, 0.8, 0.9, 0.8]);
    expect(st.marks[1].map((s) => s.id)).toEqual([1, 2]);
    st = annReduce(annReduce(st, { type: "begin" }), { type: "erase", page: 1, x: 0.5, y: 0.5, aspect: 1.4 });
    expect(st.marks[1].map((s) => s.id)).toEqual([2]);
    st = annReduce(st, { type: "clear", page: 1 });
    expect(countStrokes(st.marks)).toBe(0);
    st = annReduce(st, { type: "undo" }); // the clear is undone
    expect(st.marks[1].map((s) => s.id)).toEqual([2]);
    st = annReduce(st, { type: "undo" }); // the erase is undone
    expect(st.marks[1].map((s) => s.id)).toEqual([1, 2]);
    st = annReduce(st, { type: "undo" });
    st = annReduce(st, { type: "undo" });
    expect(countStrokes(st.marks)).toBe(0);
    expect(annReduce(st, { type: "undo" })).toBe(st); // nothing left to undo
  });
  it("an erase that touches nothing changes nothing", () => {
    const st = draw({ marks: {}, past: [] }, 1, [0.1, 0.5, 0.9, 0.5]);
    expect(annReduce(st, { type: "erase", page: 1, x: 0.5, y: 0.1, aspect: 1.4 })).toBe(st);
  });
});
