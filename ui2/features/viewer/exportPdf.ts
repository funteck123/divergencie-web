// TKT-0544: the PDF with the reader's pen, highlighter and ink burned in (vector lines on top of the original page, so text stays selectable).
// Pure placement rules are here and tested without a browser; the file writing uses pdf-lib.
import { PDFDocument, rgb, LineCapStyle } from "pdf-lib";
import { BASE_WIDTH_PT, HIGHLIGHT_ALPHA, type Annotations, type InkColour, type Stroke } from "./annotLogic";

export interface PageBox { x: number; y: number; width: number; height: number }

/**
 * A point given as fractions of the page as the reader sees it (0,0 top left) to PDF user space (origin bottom left).
 * `rotate` is the page's /Rotate (0, 90, 180, 270): the reader sees the page turned, so the fractions turn back first.
 */
export function placePoint(fx: number, fy: number, box: PageBox, rotate: number): [number, number] {
  const r = ((Math.round(rotate / 90) % 4) + 4) % 4;
  // Undo the page turn: (u, v) are fractions across and down the UNTURNED page.
  let u = fx, v = fy;
  if (r === 1) { u = fy; v = 1 - fx; }
  else if (r === 2) { u = 1 - fx; v = 1 - fy; }
  else if (r === 3) { u = 1 - fy; v = fx; }
  return [box.x + u * box.width, box.y + (1 - v) * box.height];
}

/** The ink width in PDF points: the same size the reader sees at 100 per cent zoom. */
export function inkWidthPt(s: Pick<Stroke, "kind" | "width">): number {
  return BASE_WIDTH_PT[s.width] * (s.kind === "highlighter" ? 4 : 1);
}

/** "#rgb", "#rrggbb" or "rgb(r, g, b)" to 0..1 channels; null when it is none of those. */
export function parseColour(css: string): [number, number, number] | null {
  const t = css.trim();
  let m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16) / 255) as [number, number, number];
  m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16) / 255) as [number, number, number];
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(t);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])].map((n) => Math.min(255, n) / 255) as [number, number, number];
  return null;
}

const FALLBACK: Record<InkColour, [number, number, number]> = { navy: [0.1, 0.15, 0.45], red: [0.8, 0.1, 0.1], gold: [0.9, 0.7, 0.1] };

/** The original file with every stroke drawn on its page. Pages with no strokes are left as they are. Returns the new file's bytes. */
export async function annotatePdf(bytes: Uint8Array, marks: Annotations, colourCss: (c: InkColour) => string): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  for (const [key, strokes] of Object.entries(marks)) {
    const page = pages[Number(key) - 1];
    if (!page || !strokes.length) continue;
    const cb = page.getCropBox();
    const box: PageBox = { x: cb.x, y: cb.y, width: cb.width, height: cb.height };
    const rotate = page.getRotation().angle;
    for (const s of strokes) {
      const c = parseColour(colourCss(s.colour)) ?? FALLBACK[s.colour];
      const colour = rgb(c[0], c[1], c[2]);
      const thickness = inkWidthPt(s);
      const opacity = s.kind === "highlighter" ? HIGHLIGHT_ALPHA : 1;
      const pts: [number, number][] = [];
      for (let i = 0; i + 1 < s.pts.length; i += 2) pts.push(placePoint(s.pts[i], s.pts[i + 1], box, rotate));
      if (pts.length === 1) pts.push([pts[0][0] + 0.01, pts[0][1]]); // a tap is a dot
      for (let i = 1; i < pts.length; i++) {
        page.drawLine({ start: { x: pts[i - 1][0], y: pts[i - 1][1] }, end: { x: pts[i][0], y: pts[i][1] }, thickness, color: colour, opacity, lineCap: LineCapStyle.Round });
      }
    }
  }
  const out = await doc.save();
  const copy = new Uint8Array(new ArrayBuffer(out.length));
  copy.set(out);
  return copy as Uint8Array<ArrayBuffer>;
}
