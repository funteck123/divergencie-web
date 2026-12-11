// TKT-0544 / TKT-0561: the PDF with the reader's marks burned in (vector lines and real text on top of the original page, so the page text stays selectable).
// The marks are the shared annotation toolkit's (pen, highlighter, box, arrow, text). Pure placement rules are here and tested without a browser; the file writing uses pdf-lib.
import { PDFDocument, StandardFonts, degrees, rgb, LineCapStyle, type PDFFont, type PDFPage } from "pdf-lib";
import { HIGHLIGHT_ALPHA, lineWidthPx, type AnnotDoc, type Colour, type InkMark, type TextMark } from "@/ui2/components/annotate/model";
import { LINE_HEIGHT, TEXT_PAD, wrapText } from "@/ui2/components/annotate/paint";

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

/** The size of the page as the reader sees it (a page turned a quarter has its width and height swapped). */
export function shownSize(box: PageBox, rotate: number): { w: number; h: number } {
  const odd = (((Math.round(rotate / 90) % 4) + 4) % 4) % 2 === 1;
  return odd ? { w: box.height, h: box.width } : { w: box.width, h: box.height };
}

/** The ink width in PDF points: the same size the reader sees at 100 per cent zoom on a page this wide. */
export function inkWidthPt(m: Pick<InkMark, "kind" | "width">, shownWidth: number): number {
  return lineWidthPx(m.kind, m.width, shownWidth);
}

/** Characters the standard Helvetica font cannot write (it has no CJK, emoji and so on) become "?", so one odd letter never stops the whole file. */
export function latinSafe(text: string, canEncode: (cp: number) => boolean): string {
  let out = "";
  for (const ch of text) out += ch === "\n" || canEncode(ch.codePointAt(0)!) ? ch : "?";
  return out;
}

/** The corner points of a box mark as the four edges (from the first and last point). */
export function boxCorners(m: Pick<InkMark, "pts">): [number, number][] {
  const a = m.pts[0]!, b = m.pts[m.pts.length - 1]!;
  return [[a.x, a.y], [b.x, a.y], [b.x, b.y], [a.x, b.y]];
}

/** The three points of an arrow head at the tip (pixels or points, one unit): same shape the screen draws. */
export function arrowHead(from: { x: number; y: number }, tip: { x: number; y: number }, size: number): [number, number][] {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  return [[tip.x, tip.y], [tip.x - size * Math.cos(angle - Math.PI / 6), tip.y - size * Math.sin(angle - Math.PI / 6)], [tip.x - size * Math.cos(angle + Math.PI / 6), tip.y - size * Math.sin(angle + Math.PI / 6)]];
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

const FALLBACK: Record<Colour, [number, number, number]> = { navy: [0.1, 0.15, 0.45], red: [0.8, 0.1, 0.1], gold: [0.9, 0.7, 0.1], green: [0.1, 0.5, 0.3] };
/** The arrow head is at least this many points long (the screen uses the same rule). */
const MIN_HEAD = 10;

function drawInk(page: PDFPage, m: InkMark, box: PageBox, rotate: number, colourCss: (c: Colour) => string) {
  const shown = shownSize(box, rotate);
  const c = parseColour(colourCss(m.colour)) ?? FALLBACK[m.colour];
  const color = rgb(c[0], c[1], c[2]);
  const thickness = inkWidthPt(m, shown.w);
  const opacity = m.kind === "highlight" ? HIGHLIGHT_ALPHA : 1;
  const at = (x: number, y: number) => placePoint(x, y, box, rotate);
  const line = (a: [number, number], b: [number, number]) => page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness, color, opacity, lineCap: LineCapStyle.Round });
  const pts = m.pts.map((p) => at(p.x, p.y));
  if (m.kind === "box") {
    const corners = boxCorners(m).map(([x, y]) => at(x, y));
    corners.forEach((p, i) => line(p, corners[(i + 1) % 4]!));
  } else if (m.kind === "arrow") {
    const first = m.pts[0]!, last = m.pts[m.pts.length - 1]!;
    line(pts[0]!, pts[pts.length - 1]!);
    // the head is worked out on the page as the reader sees it, then each corner is placed
    const head = arrowHead({ x: first.x * shown.w, y: first.y * shown.h }, { x: last.x * shown.w, y: last.y * shown.h }, Math.max(thickness * 4, MIN_HEAD)).map(([x, y]) => at(x / shown.w, y / shown.h));
    // drawSvgPath flips y, so the points are given as (x, -y) with no offset
    page.drawSvgPath(`M ${head[0]![0]} ${-head[0]![1]} L ${head[1]![0]} ${-head[1]![1]} L ${head[2]![0]} ${-head[2]![1]} Z`, { x: 0, y: 0, color, borderWidth: 0, opacity });
  } else {
    if (pts.length === 1) pts.push([pts[0]![0] + 0.01, pts[0]![1]]); // a tap is a dot
    if (m.kind === "highlight" && pts.length > 2) {
      // one path, so the see-through ink is even along the whole stroke (separate pieces would be darker where they overlap)
      page.drawSvgPath(`M ${pts[0]![0]} ${-pts[0]![1]} ` + pts.slice(1).map((p) => `L ${p[0]} ${-p[1]}`).join(" "), { x: 0, y: 0, borderColor: color, borderWidth: thickness, borderOpacity: opacity, borderLineCap: LineCapStyle.Butt });
    } else for (let i = 1; i < pts.length; i++) line(pts[i - 1]!, pts[i]!);
  }
}

function drawText(page: PDFPage, m: TextMark, box: PageBox, rotate: number, colourCss: (c: Colour) => string, font: PDFFont) {
  const shown = shownSize(box, rotate);
  const c = parseColour(colourCss(m.colour)) ?? FALLBACK[m.colour];
  const color = rgb(c[0], c[1], c[2]);
  const canEncode = (cp: number) => font.getCharacterSet().includes(cp);
  const text = latinSafe(m.text, canEncode);
  const lines = wrapText(text, Math.max(1, m.w * shown.w - TEXT_PAD * 2), (s) => font.widthOfTextAtSize(s, m.size));
  const lineH = m.size * LINE_HEIGHT, boxH = m.h * shown.h;
  lines.forEach((line, i) => {
    if (!line.trim() || TEXT_PAD + (i + 1) * lineH > boxH + lineH * 0.25) return; // lines that fall below the box are left out, as the screen clips them
    // the baseline sits about 0.8 of the size below the top of the line
    const [x, y] = placePoint((m.x * shown.w + TEXT_PAD) / shown.w, (m.y * shown.h + TEXT_PAD + i * lineH + m.size * 0.8) / shown.h, box, rotate);
    page.drawText(line, { x, y, size: m.size, font, color, rotate: degrees(((Math.round(rotate / 90) % 4) + 4) % 4 * 90) });
  });
}

/** The original file with every mark drawn on its page (scope = page number). Pages with no marks are left as they are. Returns the new file's bytes. */
export async function annotatePdf(bytes: Uint8Array, marks: AnnotDoc, colourCss: (c: Colour) => string): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  let font: PDFFont | null = null;
  for (const [key, list] of Object.entries(marks)) {
    const page = pages[Number(key) - 1];
    if (!page || !list.length) continue;
    const cb = page.getCropBox();
    const box: PageBox = { x: cb.x, y: cb.y, width: cb.width, height: cb.height };
    const rotate = page.getRotation().angle;
    for (const m of list) {
      if (m.kind === "text") {
        if (!m.text.trim()) continue;
        font ??= await doc.embedFont(StandardFonts.Helvetica);
        drawText(page, m, box, rotate, colourCss, font);
      } else drawInk(page, m, box, rotate, colourCss);
    }
  }
  const out = await doc.save();
  const copy = new Uint8Array(new ArrayBuffer(out.length));
  copy.set(out);
  return copy as Uint8Array<ArrayBuffer>;
}
