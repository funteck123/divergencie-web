import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import { annotatePdf, inkWidthPt, parseColour, placePoint } from "./exportPdf";
import type { Annotations } from "./annotLogic";

const box = { x: 0, y: 0, width: 200, height: 100 };
const near = (a: [number, number], b: [number, number]) => { expect(a[0]).toBeCloseTo(b[0], 6); expect(a[1]).toBeCloseTo(b[1], 6); };

describe("placePoint", () => {
  it("puts the top left of the page at the top left of the PDF box (PDF y runs up)", () => near(placePoint(0, 0, box, 0), [0, 100]));
  it("puts the bottom right at the bottom right", () => near(placePoint(1, 1, box, 0), [200, 0]));
  it("keeps the crop box offset", () => near(placePoint(0.5, 0.5, { x: 10, y: 20, width: 200, height: 100 }, 0), [110, 70]));
  it("turns back a page shown rotated 90 degrees: the reader's top left is the unturned bottom left", () => near(placePoint(0, 0, box, 90), [0, 0]));
  it("turns back 180 degrees: reader's top left is the unturned bottom right", () => near(placePoint(0, 0, box, 180), [200, 0]));
  it("turns back 270 degrees: reader's top left is the unturned top right", () => near(placePoint(0, 0, box, 270), [200, 100]));
  it("treats a negative or large angle like its equivalent", () => near(placePoint(0.25, 0.75, box, -90), placePoint(0.25, 0.75, box, 270)));
});

describe("ink size and colour", () => {
  it("highlighter is four times the pen width", () => expect(inkWidthPt({ kind: "highlighter", width: 2 })).toBe(4 * inkWidthPt({ kind: "pen", width: 2 })));
  it("reads #rgb, #rrggbb and rgb()", () => {
    expect(parseColour("#fff")).toEqual([1, 1, 1]);
    expect(parseColour("#ff0000")).toEqual([1, 0, 0]);
    expect(parseColour("rgb(0, 51, 255)")).toEqual([0, 0.2, 1]);
  });
  it("gives null for a colour it cannot read", () => expect(parseColour("var(--x)")).toBeNull());
});

describe("annotatePdf", () => {
  async function sample(pages: number, rotate = 0): Promise<Uint8Array> {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) { const p = d.addPage([200, 100]); if (rotate) p.setRotation(degrees(rotate)); }
    return d.save();
  }
  const stroke = { id: 1, kind: "pen" as const, colour: "red" as const, width: 2 as const, pts: [0.1, 0.1, 0.5, 0.5, 0.9, 0.2] };

  it("keeps every page and makes the file bigger only where there is ink", async () => {
    const src = await sample(3);
    const marks: Annotations = { 2: [stroke] };
    const out = await annotatePdf(src, marks, () => "#cc0000");
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan(src.length);
  });
  it("with no ink the pages are unchanged in number and the file still opens", async () => {
    const src = await sample(2);
    const doc = await PDFDocument.load(await annotatePdf(src, {}, () => "#000"));
    expect(doc.getPageCount()).toBe(2);
  });
  it("ignores ink on a page number the file does not have", async () => {
    const src = await sample(1);
    const doc = await PDFDocument.load(await annotatePdf(src, { 9: [stroke] }, () => "#000"));
    expect(doc.getPageCount()).toBe(1);
  });
  it("draws a single tap and a highlighter and a rotated page without throwing", async () => {
    const src = await sample(1, 90);
    const marks: Annotations = { 1: [{ ...stroke, pts: [0.3, 0.3] }, { ...stroke, id: 2, kind: "highlighter", pts: [0.1, 0.5, 0.9, 0.5] }] };
    const out = await annotatePdf(src, marks, () => "not a colour");
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });
});
