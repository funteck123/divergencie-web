import { describe, expect, it } from "vitest";
import { LocalAnnotStore, STORE_PREFIX, capToBytes, fromPdfViewer, fromSyllabus, parseDoc, parseMark, pdfLegacy, serializeDoc, syllabusLegacy, type KeyValue } from "./store";
import { MAX_STORED_BYTES, type AnnotDoc, type Mark } from "./model";

const memory = (init: Record<string, string> = {}): KeyValue & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => (k in data ? data[k]! : null), setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
};
const pen = (id: number): Mark => ({ id, kind: "pen", colour: "red", width: 2, pts: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }] });
const text = (id: number): Mark => ({ id, kind: "text", colour: "navy", x: 0.1, y: 0.2, w: 0.3, h: 0.1, text: "note", size: 14 });

describe("parseMark", () => {
  it("accepts good ink and text marks", () => {
    expect(parseMark(pen(1))).toEqual(pen(1));
    expect(parseMark(text(2))).toEqual(text(2));
  });
  it("drops broken ones: bad colour, bad width, points outside 0-1, no points, wrong kind, text without a string", () => {
    expect(parseMark({ ...pen(1), colour: "pink" })).toBeNull();
    expect(parseMark({ ...pen(1), width: 9 })).toBeNull();
    expect(parseMark({ ...pen(1), pts: [{ x: 2, y: 0 }] })).toBeNull();
    expect(parseMark({ ...pen(1), pts: [] })).toBeNull();
    expect(parseMark({ ...pen(1), kind: "laser" })).toBeNull();
    expect(parseMark({ ...text(1), text: 5 })).toBeNull();
    expect(parseMark(null)).toBeNull();
    expect(parseMark({ ...pen(1), id: 1.5 })).toBeNull();
  });
  it("keeps the text size inside its limits", () => {
    expect((parseMark({ ...text(1), size: 500 }) as { size: number }).size).toBe(72);
  });
});

describe("serializeDoc and parseDoc", () => {
  it("round-trips a document", () => {
    const d: AnnotDoc = { "1": [pen(1), text(2)], "3": [pen(3)] };
    expect(parseDoc(serializeDoc(d))).toEqual(d);
  });
  it("gives an empty document for nothing, junk, another version, and drops only the bad marks", () => {
    expect(parseDoc(null)).toEqual({});
    expect(parseDoc("{nope")).toEqual({});
    expect(parseDoc(JSON.stringify({ v: 1, scopes: {} }))).toEqual({});
    expect(parseDoc(JSON.stringify({ v: 2, scopes: { "1": [pen(1), { id: 2 }], "2": "x" } }))).toEqual({ "1": [pen(1)] });
  });
});

describe("capToBytes", () => {
  it("leaves a small document alone and drops the oldest marks of a big one", () => {
    const small: AnnotDoc = { "1": [pen(1)] };
    expect(capToBytes(small)).toBe(small);
    const big: AnnotDoc = { "1": Array.from({ length: 40 }, (_, i) => pen(i + 1)) };
    const capped = capToBytes(big, 2000);
    expect(serializeDoc(capped).length).toBeLessThanOrEqual(2000);
    expect(capped["1"]!.length).toBeLessThan(40);
    expect(capped["1"]![capped["1"]!.length - 1]!.id).toBe(40); // the newest stays
    expect(capToBytes(big, 5)).toEqual({});
    expect(MAX_STORED_BYTES).toBe(300_000);
  });
});

describe("fromSyllabus (old drawStore format)", () => {
  const old = JSON.stringify([
    { tool: "highlight", color: "--u2-color-accent", points: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.2 }] },
    { tool: "box", color: "--u2-color-error", points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }] },
    { tool: "arrow", color: "--u2-color-brand", points: [{ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.6 }] },
    { tool: "pen", color: "--u2-color-success", points: [{ x: 0.5, y: 0.5 }] },
    { tool: "laser", color: "--u2-color-error", points: [{ x: 0.5, y: 0.5 }] },
    { tool: "pen", color: "--u2-color-error", points: [] },
  ]);
  it("keeps the four tools, maps the colours (amber to gold), gives new ids, and skips broken strokes", () => {
    const d = fromSyllabus(old);
    const list = d["1"]!;
    expect(list.map((m) => (m as { kind: string }).kind)).toEqual(["highlight", "box", "arrow", "pen"]);
    expect(list.map((m) => m.colour)).toEqual(["gold", "red", "navy", "green"]);
    expect(list.map((m) => m.id)).toEqual([1, 2, 3, 4]);
  });
  it("gives an empty document for nothing or junk", () => {
    expect(fromSyllabus(null)).toEqual({});
    expect(fromSyllabus("{}")).toEqual({});
    expect(fromSyllabus("not json")).toEqual({});
    expect(fromSyllabus("[]")).toEqual({});
  });
});

describe("fromPdfViewer (old annotLogic format)", () => {
  const old = JSON.stringify({ v: 1, pages: {
    "2": [{ id: 5, kind: "pen", colour: "gold", width: 3, pts: [0.1, 0.2, 0.3, 0.4] }, { id: 6, kind: "highlighter", colour: "navy", width: 1, pts: [0.5, 0.5] }],
    "x": [{ id: 7, kind: "pen", colour: "navy", width: 1, pts: [0.1, 0.1] }],
    "4": [{ id: 8, kind: "pen", colour: "navy", width: 1, pts: [0.1] }],
  } });
  it("turns page numbers into scopes, flat points into points, highlighter into highlight, and keeps ids", () => {
    const d = fromPdfViewer(old);
    expect(Object.keys(d)).toEqual(["2"]);
    expect(d["2"]).toEqual([
      { id: 5, kind: "pen", colour: "gold", width: 3, pts: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }] },
      { id: 6, kind: "highlight", colour: "navy", width: 1, pts: [{ x: 0.5, y: 0.5 }] },
    ]);
  });
  it("gives an empty document for nothing, junk or another version", () => {
    expect(fromPdfViewer(null)).toEqual({});
    expect(fromPdfViewer("zzz")).toEqual({});
    expect(fromPdfViewer(JSON.stringify({ v: 2, pages: {} }))).toEqual({});
  });
});

describe("LocalAnnotStore", () => {
  it("saves and loads under the new key; clearing leaves an empty document, not the old marks", async () => {
    const kv = memory();
    const store = new LocalAnnotStore(kv);
    const d: AnnotDoc = { "1": [pen(1), text(2)] };
    await store.save("doc", d);
    expect(kv.data[STORE_PREFIX + "doc"]).toBeDefined();
    expect(await store.load("doc")).toEqual(d);
    await store.save("doc", {});
    expect(await store.load("doc")).toEqual({});
    expect(parseDoc(kv.data[STORE_PREFIX + "doc"]!)).toEqual({});
  });
  it("reads old marks when the new key is empty, in the order given, and never changes the old key", async () => {
    const oldSyl = JSON.stringify([{ tool: "pen", color: "--u2-color-error", points: [{ x: 0.1, y: 0.1 }] }]);
    const kv = memory({ "u2.syl.draw:u:f:i": oldSyl });
    const store = new LocalAnnotStore(kv);
    const d = await store.load("doc", [pdfLegacy("missing"), syllabusLegacy("u2.syl.draw:u:f:i")]);
    expect(d["1"]).toHaveLength(1);
    expect(kv.data["u2.syl.draw:u:f:i"]).toBe(oldSyl);
  });
  it("clearing marks that came from an old key does not bring them back on the next visit", async () => {
    const oldSyl = JSON.stringify([{ tool: "pen", color: "--u2-color-error", points: [{ x: 0.1, y: 0.1 }] }]);
    const kv = memory({ old: oldSyl });
    const store = new LocalAnnotStore(kv);
    expect(Object.keys(await store.load("doc", [syllabusLegacy("old")]))).toEqual(["1"]);
    await store.save("doc", {}); // cleared
    expect(await new LocalAnnotStore(kv).load("doc", [syllabusLegacy("old")])).toEqual({});
    expect(kv.data.old).toBe(oldSyl);
  });
  it("saving an empty document for a picture that never had marks writes nothing", async () => {
    const kv = memory();
    await new LocalAnnotStore(kv).save("doc", {});
    expect(Object.keys(kv.data)).toEqual([]);
  });
  it("prefers the new key over the old one", async () => {
    const kv = memory({ old: JSON.stringify([{ tool: "pen", color: "--u2-color-error", points: [{ x: 0.1, y: 0.1 }] }]) });
    const store = new LocalAnnotStore(kv);
    await store.save("doc", { "1": [text(1)] });
    expect(await store.load("doc", [syllabusLegacy("old")])).toEqual({ "1": [text(1)] });
  });
  it("works with no storage at all, and survives a store that throws", async () => {
    const none = new LocalAnnotStore(null);
    await none.save("doc", { "1": [pen(1)] });
    expect(await none.load("doc")).toEqual({});
    const broken: KeyValue = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); }, removeItem: () => { throw new Error("x"); } };
    const store = new LocalAnnotStore(broken);
    await expect(store.save("doc", { "1": [pen(1)] })).resolves.toBeUndefined();
    expect(await store.load("doc")).toEqual({});
  });
});
