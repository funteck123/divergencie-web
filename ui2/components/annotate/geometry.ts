// Pure geometry of the marks: pointer to fractions, hit tests (ink, box, arrow, text box), the eraser, moving and resizing a text box.
import { MIN_BOX, isText, type Mark, type Pt, type TextMark } from "./model";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Where a pointer is on the surface, as fractions, kept inside it. A surface with no size gives null. */
export function toFraction(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): Pt | null {
  if (!(rect.width > 0) || !(rect.height > 0)) return null;
  return { x: clamp01((clientX - rect.left) / rect.width), y: clamp01((clientY - rect.top) / rect.height) };
}

export const toPixel = (p: Pt, w: number, h: number): Pt => ({ x: p.x * w, y: p.y * h });

/** Keep stored points small: four decimals, and drop a point that sits almost on the one before. A single tap stays one point. */
export function tidyPoints(pts: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const x = Math.round(p.x * 10000) / 10000, y = Math.round(p.y * 10000) / 10000;
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - x) < 0.0004 && Math.abs(last.y - y) < 0.0004) continue;
    out.push({ x, y });
  }
  return out;
}

/** Distance from (px, py) to the segment a-b, all in pixels. */
export function segmentDistance(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
  return Math.hypot(px - (a.x + u * dx), py - (a.y + u * dy));
}

/** The eraser and the touch slack reach this far, in pixels, on a surface this wide. */
export const eraserRadiusPx = (surfaceW: number) => Math.max(10, surfaceW * 0.015);

/** Is the fraction point p inside the text box, grown by `slack` pixels? */
export function insideText(m: TextMark, p: Pt, w: number, h: number, slack = 0): boolean {
  const x = p.x * w, y = p.y * h;
  return x >= m.x * w - slack && x <= (m.x + m.w) * w + slack && y >= m.y * h - slack && y <= (m.y + m.h) * h + slack;
}

/** Does a round eraser or finger of this radius (pixels) at fraction point p touch the mark? Ink is touched along its line, a box along its four edges, an arrow along its line, a text box anywhere inside. */
export function hitMark(m: Mark, p: Pt, w: number, h: number, radius: number): boolean {
  if (isText(m)) return insideText(m, p, w, h, radius);
  const px = p.x * w, py = p.y * h;
  const pts = m.pts.map((q) => toPixel(q, w, h));
  const first = pts[0], last = pts[pts.length - 1];
  if (!first || !last) return false;
  if (pts.length === 1) return Math.hypot(px - first.x, py - first.y) <= radius;
  if (m.kind === "box") {
    const c = [first, { x: last.x, y: first.y }, last, { x: first.x, y: last.y }];
    return c.some((q, i) => segmentDistance(px, py, q, c[(i + 1) % 4]!) <= radius);
  }
  if (m.kind === "arrow") return segmentDistance(px, py, first, last) <= radius;
  for (let i = 1; i < pts.length; i++) if (segmentDistance(px, py, pts[i - 1]!, pts[i]!) <= radius) return true;
  return false;
}

/** The marks without the ones the eraser touches. The same array when nothing was touched. */
export function eraseAt(marks: readonly Mark[], p: Pt, w: number, h: number, radius = eraserRadiusPx(w)): readonly Mark[] {
  const kept = marks.filter((m) => !hitMark(m, p, w, h, radius));
  return kept.length === marks.length ? marks : kept;
}

/** The top-most text box at p (the last drawn wins), or null. */
export function textAt(marks: readonly Mark[], p: Pt, w: number, h: number, slack = 0): TextMark | null {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i]!;
    if (isText(m) && insideText(m, p, w, h, slack)) return m;
  }
  return null;
}

type Rect = { x: number; y: number; w: number; h: number };

/** Move a box by a fraction offset, kept inside the surface. */
export function moveRect<T extends Rect>(r: T, dx: number, dy: number): T {
  return { ...r, x: Math.min(1 - r.w, Math.max(0, r.x + dx)), y: Math.min(1 - r.h, Math.max(0, r.y + dy)) };
}

/** Drag the bottom-right corner to (px, py): the top-left stays; the box keeps at least MIN_BOX and stays inside the surface. */
export function resizeRect<T extends Rect>(r: T, px: number, py: number, minW = MIN_BOX, minH = MIN_BOX): T {
  const w = Math.min(1 - r.x, Math.max(minW, px - r.x));
  const h = Math.min(1 - r.y, Math.max(minH, py - r.y));
  return { ...r, w, h };
}
