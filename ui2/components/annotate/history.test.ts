import { describe, expect, it } from "vitest";
import { annReduce, emptyState, remember, undoStep, withScope } from "./history";
import { MAX_UNDO, type AnnotDoc, type InkMark, type Mark } from "./model";

const mark = (): Omit<InkMark, "id"> => ({ kind: "pen", colour: "navy", width: 2, pts: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }] });
const textMark = (id: number): Mark => ({ id, kind: "text", colour: "navy", x: 0.1, y: 0.1, w: 0.3, h: 0.1, text: "a", size: 14 });

describe("remember and undoStep", () => {
  it("remember keeps the newest MAX_UNDO states", () => {
    let past: AnnotDoc[] = [];
    for (let i = 0; i < MAX_UNDO + 5; i++) past = remember(past, { [String(i)]: [] });
    expect(past).toHaveLength(MAX_UNDO);
    expect(Object.keys(past[past.length - 1]!)[0]).toBe(String(MAX_UNDO + 4));
  });
  it("undoStep steps back newest first, and gives null when there is nothing", () => {
    const a: AnnotDoc = {}, b: AnnotDoc = { "1": [textMark(1)] };
    expect(undoStep([a, b])).toEqual({ past: [a], restored: b });
    expect(undoStep([])).toBeNull();
  });
});

describe("withScope", () => {
  it("replaces a scope's list and drops an empty scope, leaving the others", () => {
    const d: AnnotDoc = { "1": [textMark(1)], "2": [textMark(2)] };
    expect(withScope(d, "1", [])).toEqual({ "2": [textMark(2)] });
    expect(withScope(d, "3", [textMark(3)])["3"]).toHaveLength(1);
    expect(d["1"]).toHaveLength(1); // the input is not changed
  });
});

describe("annReduce", () => {
  it("add gives the mark the next id and remembers the state", () => {
    const s1 = annReduce(emptyState(), { type: "add", scope: "1", mark: mark() });
    const s2 = annReduce(s1, { type: "add", scope: "2", mark: mark() });
    expect(s1.doc["1"]![0]!.id).toBe(1);
    expect(s2.doc["2"]![0]!.id).toBe(2);
    expect(s2.past).toHaveLength(2);
  });
  it("undo brings back the state before the last change, and is a no-op with no steps", () => {
    const s1 = annReduce(emptyState(), { type: "add", scope: "1", mark: mark() });
    expect(annReduce(s1, { type: "undo" }).doc).toEqual({});
    const fresh = emptyState();
    expect(annReduce(fresh, { type: "undo" })).toBe(fresh);
  });
  it("begin + erase is one undo step for a whole erasing gesture", () => {
    let s = annReduce(emptyState(), { type: "add", scope: "1", mark: { ...mark(), pts: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }] } });
    s = annReduce(s, { type: "add", scope: "1", mark: { ...mark(), pts: [{ x: 0.1, y: 0.8 }, { x: 0.2, y: 0.8 }] } });
    const before = s.past.length;
    s = annReduce(s, { type: "begin" });
    s = annReduce(s, { type: "erase", scope: "1", at: { x: 0.15, y: 0.1 }, w: 1000, h: 1000 });
    s = annReduce(s, { type: "erase", scope: "1", at: { x: 0.15, y: 0.8 }, w: 1000, h: 1000 });
    expect(s.doc).toEqual({});
    expect(s.past).toHaveLength(before + 1);
    expect(Object.keys(annReduce(s, { type: "undo" }).doc)).toEqual(["1"]);
    expect(annReduce(s, { type: "undo" }).doc["1"]).toHaveLength(2);
  });
  it("erase that touches nothing returns the same state", () => {
    const s = annReduce(emptyState(), { type: "add", scope: "1", mark: mark() });
    expect(annReduce(s, { type: "erase", scope: "1", at: { x: 0.9, y: 0.9 }, w: 1000, h: 1000 })).toBe(s);
    expect(annReduce(s, { type: "erase", scope: "9", at: { x: 0.1, y: 0.1 }, w: 1000, h: 1000 })).toBe(s);
  });
  it("update replaces the mark with that id, with no undo step of its own", () => {
    let s = annReduce(emptyState(), { type: "add", scope: "1", mark: { kind: "text", colour: "navy", x: 0.1, y: 0.1, w: 0.3, h: 0.1, text: "a", size: 14 } });
    const steps = s.past.length;
    s = annReduce(s, { type: "update", scope: "1", mark: { ...(s.doc["1"]![0] as Mark), text: "abc" } as Mark });
    expect((s.doc["1"]![0] as { text: string }).text).toBe("abc");
    expect(s.past).toHaveLength(steps);
    expect(annReduce(s, { type: "update", scope: "1", mark: textMark(99) })).toBe(s);
  });
  it("remove and clear change the scope and remember; both are no-ops when there is nothing to remove", () => {
    const s = annReduce(emptyState(), { type: "add", scope: "1", mark: mark() });
    expect(annReduce(s, { type: "remove", scope: "1", id: 1 }).doc).toEqual({});
    expect(annReduce(s, { type: "remove", scope: "1", id: 42 })).toBe(s);
    const cleared = annReduce(s, { type: "clear", scope: "1" });
    expect(cleared.doc).toEqual({});
    expect(cleared.past).toHaveLength(2);
    expect(annReduce(cleared, { type: "clear", scope: "1" })).toBe(cleared);
  });
  it("load replaces the document and starts the undo steps again", () => {
    const s1 = annReduce(emptyState(), { type: "add", scope: "1", mark: mark() });
    const loaded = annReduce(s1, { type: "load", doc: { "5": [textMark(4)] } });
    expect(loaded.past).toEqual([]);
    expect(Object.keys(loaded.doc)).toEqual(["5"]);
  });
});

describe("scaleY (a sheet that gets taller)", () => {
  it("moves every y and text height by the factor, leaves x, adds no undo step", () => {
    const withInk = annReduce(emptyState(), { type: "add", scope: "s", mark: mark() });
    const withText = annReduce(withInk, { type: "add", scope: "s", mark: { kind: "text", colour: "navy", x: 0.1, y: 0.4, w: 0.3, h: 0.2, text: "a", size: 14 } });
    const out = annReduce(withText, { type: "scaleY", scope: "s", factor: 0.5 });
    const [ink, txt] = out.doc.s as [InkMark, Extract<Mark, { kind: "text" }>];
    expect(ink.pts).toEqual([{ x: 0.1, y: 0.05 }, { x: 0.2, y: 0.05 }]);
    expect([txt.y, txt.h, txt.x, txt.w]).toEqual([0.2, 0.1, 0.1, 0.3]);
    expect(out.past).toEqual(withText.past);
  });
  it("ignores an empty scope and a bad factor", () => {
    const st = annReduce(emptyState(), { type: "add", scope: "s", mark: mark() });
    expect(annReduce(st, { type: "scaleY", scope: "other", factor: 0.5 })).toBe(st);
    expect(annReduce(st, { type: "scaleY", scope: "s", factor: 0 })).toBe(st);
    expect(annReduce(st, { type: "scaleY", scope: "s", factor: Number.NaN })).toBe(st);
  });
});
