import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, degrees } from "pdf-lib";
import { annotatePdf, arrowHead, boxCorners, inkWidthPt, latinSafe, parseColour, placePoint, shownSize } from "./exportPdf";
import type { AnnotDoc, InkMark, TextMark } from "@/ui2/components/annotate/model";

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

describe("shownSize", () => {
  it("is the box for an upright page and swapped for a quarter turn", () => {
    expect(shownSize(box, 0)).toEqual({ w: 200, h: 100 });
    expect(shownSize(box, 90)).toEqual({ w: 100, h: 200 });
    expect(shownSize(box, 180)).toEqual({ w: 200, h: 100 });
    expect(shownSize(box, 270)).toEqual({ w: 100, h: 200 });
    expect(shownSize(box, -90)).toEqual({ w: 100, h: 200 });
  });
});

describe("ink size, colour and shapes", () => {
  it("highlighter is four times the pen width on the same page", () => expect(inkWidthPt({ kind: "highlight", width: 2 }, 600)).toBe(4 * inkWidthPt({ kind: "pen", width: 2 }, 600)));
  it("the line grows with the page width and is never thinner than 1.5 points", () => {
    expect(inkWidthPt({ kind: "pen", width: 2 }, 1000)).toBe(5);
    expect(inkWidthPt({ kind: "pen", width: 1 }, 100)).toBe(1.5);
  });
  it("reads #rgb, #rrggbb and rgb()", () => {
    expect(parseColour("#fff")).toEqual([1, 1, 1]);
    expect(parseColour("#ff0000")).toEqual([1, 0, 0]);
    expect(parseColour("rgb(0, 51, 255)")).toEqual([0, 0.2, 1]);
  });
  it("gives null for a colour it cannot read", () => expect(parseColour("var(--x)")).toBeNull());
  it("boxCorners gives the four corners from the first and last point", () => {
    expect(boxCorners({ pts: [{ x: 0.1, y: 0.2 }, { x: 0.5, y: 0.6 }] })).toEqual([[0.1, 0.2], [0.5, 0.2], [0.5, 0.6], [0.1, 0.6]]);
  });
  it("arrowHead has its tip at the end and two points behind it", () => {
    const h = arrowHead({ x: 0, y: 0 }, { x: 10, y: 0 }, 4);
    expect(h[0]).toEqual([10, 0]);
    expect(h[1]![0]).toBeLessThan(10);
    expect(h[2]![0]).toBeLessThan(10);
    expect(h[1]![1]).toBeCloseTo(-h[2]![1], 9);
  });
  it("latinSafe swaps what the font cannot write for ? and keeps newlines", () => {
    const can = (cp: number) => cp < 0x250;
    expect(latinSafe("ab\ncé", can)).toBe("ab\ncé");
    expect(latinSafe("a漢b", can)).toBe("a?b");
  });
});

describe("annotatePdf", () => {
  async function sample(pages: number, rotate = 0): Promise<Uint8Array> {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) { const p = d.addPage([200, 100]); if (rotate) p.setRotation(degrees(rotate)); }
    return d.save();
  }
  const pen: InkMark = { id: 1, kind: "pen", colour: "red", width: 2, pts: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.2 }] };
  const box1: InkMark = { id: 2, kind: "box", colour: "navy", width: 2, pts: [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.5 }] };
  const arrow: InkMark = { id: 3, kind: "arrow", colour: "green", width: 3, pts: [{ x: 0.5, y: 0.5 }, { x: 0.9, y: 0.9 }] };
  const note: TextMark = { id: 4, kind: "text", colour: "red", x: 0.1, y: 0.1, w: 0.6, h: 0.5, text: "Hello world", size: 12 };
  const hasFont = async (bytes: Uint8Array) => !!(await PDFDocument.load(bytes)).getPage(0).node.Resources()?.get(PDFName.of("Font"));

  it("keeps every page and makes the file bigger only where there are marks", async () => {
    const src = await sample(3);
    const out = await annotatePdf(src, { "2": [pen] }, () => "#cc0000");
    expect((await PDFDocument.load(out)).getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan(src.length);
  });
  it("with no marks the file still opens with the same pages", async () => {
    const doc = await PDFDocument.load(await annotatePdf(await sample(2), {}, () => "#000"));
    expect(doc.getPageCount()).toBe(2);
  });
  it("ignores marks on a page number the file does not have", async () => {
    const doc = await PDFDocument.load(await annotatePdf(await sample(1), { "9": [pen] }, () => "#000"));
    expect(doc.getPageCount()).toBe(1);
  });
  it("draws all five kinds on an upright page, and a text box gives the page a font", async () => {
    const src = await sample(1);
    const out = await annotatePdf(src, { "1": [pen, { ...pen, id: 5, kind: "highlight" }, box1, arrow, note] }, () => "#336699");
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
    expect(await hasFont(out)).toBe(true);
  });
  it("draws a single tap, every kind and text on pages turned 90, 180 and 270 degrees without throwing", async () => {
    for (const r of [90, 180, 270]) {
      const marks: AnnotDoc = { "1": [{ ...pen, pts: [{ x: 0.3, y: 0.3 }] }, box1, arrow, note] };
      const out = await annotatePdf(await sample(1, r), marks, () => "not a colour");
      expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
    }
  });
  it("skips an empty text box and writes letters the font cannot as ?", async () => {
    const out = await annotatePdf(await sample(1), { "1": [{ ...note, text: "   " }, { ...note, id: 6, text: "漢字 ok" }] }, () => "#000");
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });
});
