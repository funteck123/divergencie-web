// TKT-0563: a handwritten answer. The pad (HandwritingPad.tsx) draws with the shared annotation toolkit; this file turns the marks into the PNG that is sent to the grader,
// and holds the small pure rules around it (where the ink is kept, how to tell that it changed, how far the ink reaches).
import { paintMarks, readColours, readFont } from "@/ui2/components/annotate";
import { STORE_PREFIX } from "@/ui2/components/annotate/store";
import { isInk, isText, type Mark } from "@/ui2/components/annotate/model";

/** The drawing as the quiz screen holds it: the marks and the sheet's height over its width (the sheet may be several pages tall). */
export interface InkAnswer { marks: readonly Mark[]; aspect: number; sig: string }

/** The scope the pad keeps its marks under. */
export const SHEET_SCOPE = "sheet";
/** One page of the sheet: height over width. */
export const PAGE_ASPECT = 6 / 5;
export const MAX_PAGES = 4;
/** The longest side of the picture sent to the grader, in pixels. Bigger pictures are scaled down. */
export const MAX_SIDE_PX = 1600;
/** Empty paper kept round the ink, as a fraction of the sheet. */
export const MARGIN = 0.03;
/** The grader refuses a picture over 1.5 MB of bytes; as a data address that is about 2 million characters. Stay a little under. */
export const MAX_DATA_URI_CHARS = 1_900_000;
/** The most a handwritten answer may take in localStorage before the oldest strokes are dropped. */
export const INK_STORE_BYTES = 600_000;

export const inkDocKey = (account: string, paperId: string, q: string) => `solver-hw:${account}:${paperId}:${q}`;
export const pagesKey = (docKey: string) => `${docKey}:pages`;

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** The box the ink reaches (fractions of the sheet), grown by the margin and kept inside the sheet. null when there is nothing drawn. */
export function inkBounds(marks: readonly Mark[], margin = MARGIN): Box | null {
  let b: Box | null = null;
  const grow = (x: number, y: number) => { b = b ? { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) } : { x0: x, y0: y, x1: x, y1: y }; };
  for (const m of marks) {
    if (isInk(m)) m.pts.forEach((p) => grow(p.x, p.y));
    else if (isText(m)) { grow(m.x, m.y); grow(m.x + m.w, m.y + m.h); }
  }
  if (!b) return null;
  const k = b as Box;
  return { x0: Math.max(0, k.x0 - margin), y0: Math.max(0, k.y0 - margin), x1: Math.min(1, k.x1 + margin), y1: Math.min(1, k.y1 + margin) };
}

/** The pixel size of the picture for a crop of cropW x cropH pixels: scaled down so the longest side is at most maxSide, never scaled up. */
export function fitSize(cropW: number, cropH: number, maxSide = MAX_SIDE_PX): { w: number; h: number } {
  const k = Math.min(1, maxSide / Math.max(cropW, cropH, 1));
  return { w: Math.max(1, Math.round(cropW * k)), h: Math.max(1, Math.round(cropH * k)) };
}

/** A short text that changes when the drawing changes (FNV-1a over every mark). Two different drawings give different texts. */
export function hashMarks(marks: readonly Mark[]): string {
  let h = 0x811c9dc5;
  const feed = (s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
  for (const m of marks) {
    feed(`${m.id}|${m.kind}|${m.colour}|`);
    if (isInk(m)) { feed(`${m.width}|`); for (const p of m.pts) feed(`${Math.round(p.x * 10000)},${Math.round(p.y * 10000)};`); }
    else feed(`${m.x},${m.y},${m.w},${m.h},${m.text}`);
  }
  return `${marks.length}-${h.toString(16)}`;
}

/** The sheet's pixel size for a width: pages tall. */
export const sheetHeight = (w: number, pages: number) => Math.round(w * PAGE_ASPECT * pages);

/** Is there saved ink under this key on this device? Used to open a question on Handwrite again after a reload. */
export function hasSavedInk(docKey: string, kv: Pick<Storage, "getItem"> | null = safeLocal()): boolean {
  try {
    const raw = kv?.getItem(STORE_PREFIX + docKey);
    if (!raw) return false;
    const scopes = (JSON.parse(raw) as { scopes?: Record<string, unknown[]> }).scopes ?? {};
    return Array.isArray(scopes[SHEET_SCOPE]) && scopes[SHEET_SCOPE].length > 0;
  } catch { return false; }
}

/** Forget the ink of these questions (the attempt is finished or thrown away). */
export function forgetInk(docKeys: readonly string[], kv: Pick<Storage, "removeItem"> | null = safeLocal()) {
  for (const k of docKeys) { try { kv?.removeItem(STORE_PREFIX + k); kv?.removeItem(pagesKey(k)); } catch { /* blocked storage: nothing was kept */ } }
}

function safeLocal(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/**
 * The drawing as a PNG data address: black ink colours as the toolkit draws them, on white paper, cropped to the ink and its margin.
 * Browser only (it uses a canvas). Returns null when nothing is drawn. `from` is any element, used to read the colour tokens.
 */
export async function renderInkPng(ink: Pick<InkAnswer, "marks" | "aspect">, fromEl?: Element): Promise<string | null> {
  const from = fromEl ?? document.querySelector(".u2") ?? document.body; // the design tokens live on .u2
  const box = inkBounds(ink.marks);
  if (!box) return null;
  const W = 1200, H = Math.round(W * ink.aspect);
  const full = document.createElement("canvas");
  paintMarks(full, ink.marks, { w: W, h: H, dpr: 1, colour: readColours(from), fontFamily: readFont(from) });
  const sx = Math.floor(box.x0 * W), sy = Math.floor(box.y0 * H), sw = Math.max(1, Math.ceil((box.x1 - box.x0) * W)), sh = Math.max(1, Math.ceil((box.y1 - box.y0) * H));
  const bg = getComputedStyle(from).getPropertyValue("--u2-color-bg").trim() || "white";
  // a long answer is scaled down in steps until the picture is small enough for the grader (1.5 MB is its limit; the text form is a third bigger than the bytes)
  for (const side of [MAX_SIDE_PX, 1100, 800]) {
    const out = fitSize(sw, sh, side);
    const canvas = document.createElement("canvas");
    canvas.width = out.w; canvas.height = out.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.w, out.h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(full, sx, sy, sw, sh, 0, 0, out.w, out.h);
    const uri = canvas.toDataURL("image/png");
    if (uri.length < MAX_DATA_URI_CHARS || side === 800) return uri;
  }
  return null;
}
