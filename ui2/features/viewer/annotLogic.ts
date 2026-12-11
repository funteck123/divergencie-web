// Pure rules of the viewer's pen, highlighter and eraser (Job 29). No browser here, so they are tested without one.
// A stroke stores its points as fractions of the page (0 to 1 across, 0 to 1 down), so it stays on the same spot of the page at every zoom.

export type Tool = "pan" | "pen" | "highlighter" | "eraser";
export type InkColour = "navy" | "red" | "gold";
export type InkWidth = 1 | 2 | 3;

export interface Stroke {
  id: number;
  kind: "pen" | "highlighter";
  colour: InkColour;
  width: InkWidth;
  /** Flat list x0, y0, x1, y1 ... as fractions of the page. */
  pts: number[];
}
/** Strokes per page number. */
export type Annotations = Record<number, Stroke[]>;

export const COLOURS: readonly InkColour[] = ["navy", "red", "gold"];
export const WIDTHS: readonly InkWidth[] = [1, 2, 3];
/** The design tokens the three colours are read from (the canvas reads them at draw time, so no raw colour lives here). */
export const COLOUR_TOKEN: Record<InkColour, string> = { navy: "--u2-color-brand", red: "--u2-color-error", gold: "--u2-color-warning" };
/** Line width in page points (the size at 100 per cent zoom); the highlighter is four times wider. */
const BASE_WIDTH: Record<InkWidth, number> = { 1: 1.5, 2: 3, 3: 6 };
/** The same widths, for code outside this file (the PDF export). */
export const BASE_WIDTH_PT = BASE_WIDTH;
export const HIGHLIGHT_ALPHA = 0.4;
/** The eraser reaches this far from its centre, as a fraction of the page width. */
export const ERASER_RADIUS = 0.018;
export const MAX_STORED_BYTES = 300_000;
export const MAX_UNDO = 50;

/** Where a pointer is on a page, as fractions (0 to 1) of the page box. A page with no size gives null. */
export function pageFraction(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): [number, number] | null {
  if (!(rect.width > 0) || !(rect.height > 0)) return null;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return [clamp((clientX - rect.left) / rect.width), clamp((clientY - rect.top) / rect.height)];
}

/** A fraction of the page back to pixels of a box of this size. */
export function toBox(pts: readonly number[], w: number, h: number): number[] {
  return pts.map((v, i) => (i % 2 === 0 ? v * w : v * h));
}

/** The drawn width in pixels at this zoom. */
export function strokeWidthPx(s: Pick<Stroke, "kind" | "width">, scale: number): number {
  return BASE_WIDTH[s.width] * (s.kind === "highlighter" ? 4 : 1) * scale;
}

/** Keep stored points small: four decimals, and drop points that sit almost on the one before. A single tap stays one point. */
export function tidyPoints(pts: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = Math.round(pts[i] * 10000) / 10000;
    const y = Math.round(pts[i + 1] * 10000) / 10000;
    const n = out.length;
    if (n >= 2 && Math.abs(out[n - 2] - x) < 0.0004 && Math.abs(out[n - 1] - y) < 0.0004) continue;
    out.push(x, y);
  }
  return out;
}

export function nextId(a: Annotations): number {
  let m = 0;
  for (const list of Object.values(a)) for (const s of list) m = Math.max(m, s.id);
  return m + 1;
}

export function addStroke(a: Annotations, page: number, s: Stroke): Annotations {
  return { ...a, [page]: [...(a[page] ?? []), s] };
}

export function clearPage(a: Annotations, page: number): Annotations {
  if (!a[page]?.length) return a;
  const next = { ...a };
  delete next[page];
  return next;
}

export function countStrokes(a: Annotations): number {
  return Object.values(a).reduce((n, l) => n + l.length, 0);
}

/** Distance from point (x, y) to the segment a-b. `aspect` is page height over page width, so a unit is the same length across and down. */
function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number, aspect: number): number {
  const px = x, py = y * aspect, x1 = ax, y1 = ay * aspect, x2 = bx, y2 = by * aspect;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Does a round eraser of this radius (fraction of page width) centred at (x, y) touch the stroke? */
export function hitStroke(s: Stroke, x: number, y: number, radius: number, aspect: number): boolean {
  const p = s.pts;
  if (p.length < 2) return false;
  if (p.length === 2) return Math.hypot(x - p[0], (y - p[1]) * aspect) <= radius;
  for (let i = 0; i + 3 < p.length; i += 2) if (segDist(x, y, p[i], p[i + 1], p[i + 2], p[i + 3], aspect) <= radius) return true;
  return false;
}

/** Remove every stroke on the page that the eraser touches. Gives back the same object when nothing was touched. */
export function eraseAt(a: Annotations, page: number, x: number, y: number, radius: number, aspect: number): Annotations {
  const list = a[page];
  if (!list?.length) return a;
  const kept = list.filter((s) => !hitStroke(s, x, y, radius, aspect));
  if (kept.length === list.length) return a;
  const next = { ...a };
  if (kept.length) next[page] = kept;
  else delete next[page];
  return next;
}

/** Undo: the list of earlier states. Remember the state before a change (the newest last), keep the last MAX_UNDO. */
export function remember(past: readonly Annotations[], before: Annotations, max = MAX_UNDO): Annotations[] {
  return [...past, before].slice(-max);
}
export function undo(past: readonly Annotations[]): { past: Annotations[]; restored: Annotations } | null {
  if (!past.length) return null;
  return { past: past.slice(0, -1), restored: past[past.length - 1] };
}

/** The strokes plus the undo steps, moved only by these actions (a reducer, so it is tested without a browser). */
export interface AnnState { marks: Annotations; past: Annotations[] }
export type AnnAction =
  | { type: "begin" } // a drawing, erasing or clearing gesture starts: remember the state to come back to
  | { type: "stroke"; page: number; stroke: Omit<Stroke, "id"> }
  | { type: "erase"; page: number; x: number; y: number; aspect: number }
  | { type: "clear"; page: number }
  | { type: "undo" };
export function annReduce(st: AnnState, a: AnnAction): AnnState {
  switch (a.type) {
    case "begin": return { ...st, past: remember(st.past, st.marks) };
    case "stroke": return { ...st, marks: addStroke(st.marks, a.page, { ...a.stroke, id: nextId(st.marks) }) };
    case "erase": { const m = eraseAt(st.marks, a.page, a.x, a.y, ERASER_RADIUS, a.aspect); return m === st.marks ? st : { ...st, marks: m }; }
    case "clear": return { marks: clearPage(st.marks, a.page), past: remember(st.past, st.marks) };
    case "undo": { const u = undo(st.past); return u ? { marks: u.restored, past: u.past } : st; }
  }
}

// --- saving in the browser ---

/** A short fixed-length key for a document: FNV-1a of its address and title. */
export function docKey(url: string, title: string): string {
  let h = 0x811c9dc5;
  const s = `${url}\n${title}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `u2pdfv-ann:${h.toString(16).padStart(8, "0")}`;
}

export function serialize(a: Annotations): string {
  return JSON.stringify({ v: 1, pages: a });
}

/** Drop the oldest strokes (lowest id) until the saved text fits in maxBytes. */
export function capToBytes(a: Annotations, maxBytes = MAX_STORED_BYTES): Annotations {
  let cur = a;
  while (serialize(cur).length > maxBytes && countStrokes(cur) > 0) {
    let oldest: { page: number; id: number } | null = null;
    for (const [pg, list] of Object.entries(cur)) for (const s of list) if (!oldest || s.id < oldest.id) oldest = { page: Number(pg), id: s.id };
    if (!oldest) break;
    const o = oldest;
    const list = (cur[o.page] ?? []).filter((s) => s.id !== o.id);
    cur = { ...cur };
    if (list.length) cur[o.page] = list;
    else delete cur[o.page];
  }
  return cur;
}

/** Read saved text back; anything broken or odd gives an empty result, never an error. */
export function parseSaved(text: string | null): Annotations {
  if (!text) return {};
  try {
    const data = JSON.parse(text) as { v?: number; pages?: Record<string, unknown> };
    if (data?.v !== 1 || typeof data.pages !== "object" || !data.pages) return {};
    const out: Annotations = {};
    for (const [pg, list] of Object.entries(data.pages)) {
      const page = Number(pg);
      if (!Number.isInteger(page) || page < 1 || !Array.isArray(list)) continue;
      const strokes = list.filter((s): s is Stroke => {
        const t = s as Partial<Stroke> | null;
        return !!t && Number.isFinite(t.id) && (t.kind === "pen" || t.kind === "highlighter") && !!t.colour && COLOURS.includes(t.colour) && !!t.width && WIDTHS.includes(t.width) && Array.isArray(t.pts) && t.pts.length >= 2 && t.pts.length % 2 === 0 && t.pts.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
      });
      if (strokes.length) out[page] = strokes;
    }
    return out;
  } catch {
    return {};
  }
}

interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function loadAnnotations(store: Store | null, key: string): Annotations {
  try { return parseSaved(store?.getItem(key) ?? null); } catch { return {}; }
}

/** Save (capped). An empty set removes the entry. A full or blocked store is ignored: drawing still works for this visit. */
export function saveAnnotations(store: Store | null, key: string, a: Annotations): void {
  try {
    if (!store) return;
    if (countStrokes(a) === 0) store.removeItem(key);
    else store.setItem(key, serialize(capToBytes(a)));
  } catch { /* storage full or blocked */ }
}
