// Draws marks onto a canvas. Colours and the font come from the design tokens at draw time (the tokens live on the app's own scope, not on the document root).
import { COLOUR_TOKEN, HIGHLIGHT_ALPHA, isInk, isText, lineWidthPx, type Colour, type InkMark, type Mark, type TextMark } from "./model";
import { toPixel } from "./geometry";

export const TEXT_PAD = 4;
export const LINE_HEIGHT = 1.45;

export interface PaintOptions {
  /** Css size of the surface; the canvas backing store is this times dpr. */
  w: number; h: number; dpr: number;
  colour: (c: Colour) => string;
  fontFamily: string;
  /** Multiplies the text size (1 = css px as stored; a zoomed PDF page passes its zoom). */
  textScale?: number;
  /** A text box being edited is drawn by the editor, not the canvas. */
  skipId?: number;
}

/** The colour of each name as it applies at an element. */
export function readColours(from: Element): (c: Colour) => string {
  const cs = getComputedStyle(from);
  return (c) => cs.getPropertyValue(COLOUR_TOKEN[c]).trim() || cs.color;
}
export const readFont = (from: Element): string => getComputedStyle(from).getPropertyValue("--u2-font-sans").trim() || "sans-serif";

/** Break text into lines that fit maxWidth (words stay whole unless one is longer than a line; a newline always breaks). */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const tryLine = line ? `${line} ${word}` : word;
      if (!line || measure(tryLine) <= maxWidth) { line = tryLine; continue; }
      out.push(line);
      line = word;
    }
    // a single word wider than the line is cut at the character that no longer fits
    while (line.length > 1 && measure(line) > maxWidth) {
      let n = line.length - 1;
      while (n > 1 && measure(line.slice(0, n)) > maxWidth) n--;
      out.push(line.slice(0, n));
      line = line.slice(n);
    }
    out.push(line);
  }
  return out;
}

function paintInk(ctx: CanvasRenderingContext2D, m: InkMark, o: PaintOptions) {
  const pts = m.pts.map((p) => toPixel(p, o.w, o.h));
  const first = pts[0], last = pts[pts.length - 1];
  if (!first || !last) return;
  const width = lineWidthPx(m.kind, m.width, o.w);
  const colour = o.colour(m.colour);
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = m.kind === "highlight" ? "butt" : "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = m.kind === "highlight" ? HIGHLIGHT_ALPHA : 1;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (m.kind === "box") {
    ctx.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y);
  } else if (m.kind === "arrow") {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    const angle = Math.atan2(last.y - first.y, last.x - first.x), head = Math.max(width * 4, 10);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x - head * Math.cos(angle - Math.PI / 6), last.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(last.x - head * Math.cos(angle + Math.PI / 6), last.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  } else {
    // smooth line through the midpoints of the points
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i + 1 < pts.length; i++) ctx.quadraticCurveTo(pts[i]!.x, pts[i]!.y, (pts[i]!.x + pts[i + 1]!.x) / 2, (pts[i]!.y + pts[i + 1]!.y) / 2);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintText(ctx: CanvasRenderingContext2D, m: TextMark, o: PaintOptions) {
  const size = m.size * (o.textScale ?? 1);
  const x = m.x * o.w, y = m.y * o.h, w = m.w * o.w, h = m.h * o.h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = o.colour(m.colour);
  ctx.font = `${size}px ${o.fontFamily}`;
  ctx.textBaseline = "top";
  const lines = wrapText(m.text, Math.max(1, w - TEXT_PAD * 2), (s) => ctx.measureText(s).width);
  lines.forEach((line, i) => ctx.fillText(line, x + TEXT_PAD, y + TEXT_PAD + i * size * LINE_HEIGHT));
  ctx.restore();
}

/** Clear the canvas and draw every mark: highlights first (under), then pens, boxes, arrows and text in the order they were made. */
export function paintMarks(canvas: HTMLCanvasElement, marks: readonly Mark[], o: PaintOptions) {
  canvas.width = Math.max(1, Math.floor(o.w * o.dpr));
  canvas.height = Math.max(1, Math.floor(o.h * o.dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
  const ordered = [...marks.filter((m) => isInk(m) && m.kind === "highlight"), ...marks.filter((m) => !(isInk(m) && m.kind === "highlight"))];
  for (const m of ordered) {
    if (m.id === o.skipId) continue;
    if (isText(m)) paintText(ctx, m, o);
    else paintInk(ctx, m, o);
  }
}
