// TKT-0561/0562: the one set of marks the annotation toolkit draws, whatever view it sits in (PDF page, syllabus picture, Test-mode answer).
// Points and boxes are fractions of the surface (0 to 1 across, 0 to 1 down), so a mark stays on the same spot at every zoom and size.

export type InkKind = "pen" | "highlight" | "box" | "arrow";
export type MarkTool = InkKind | "text" | "eraser";
/** "pan" is only offered by a view that scrolls or zooms (the PDF viewer). */
export type Tool = MarkTool | "pan";
export type Colour = "navy" | "red" | "gold" | "green";
export type Width = 1 | 2 | 3;

export interface Pt { x: number; y: number }
export interface InkMark { id: number; kind: InkKind; colour: Colour; width: Width; pts: Pt[] }
/** A text box: x, y, w, h are fractions of the surface; size is the text height in css px at a text scale of 1. */
export interface TextMark { id: number; kind: "text"; colour: Colour; x: number; y: number; w: number; h: number; text: string; size: number }
export type Mark = InkMark | TextMark;
/** A mark before it has an id (Omit on a union loses the fields, so it is spelled out). */
export type NewMark = Omit<InkMark, "id"> | Omit<TextMark, "id">;
/** The marks of one document, by scope (a PDF page number as text; one scope for a picture or an answer). */
export type AnnotDoc = Record<string, Mark[]>;

export const TOOLS: readonly MarkTool[] = ["pen", "highlight", "box", "arrow", "text", "eraser"];
export const COLOURS: readonly Colour[] = ["navy", "red", "gold", "green"];
export const WIDTHS: readonly Width[] = [1, 2, 3];
export const DEFAULT_TOOL: MarkTool = "pen";
export const DEFAULT_COLOUR: Colour = "navy";
export const DEFAULT_WIDTH: Width = 2;
export const DEFAULT_SCOPE = "1";
/** The design tokens the colours are read from at draw time, so no raw colour lives here. */
export const COLOUR_TOKEN: Record<Colour, string> = { navy: "--u2-color-brand", red: "--u2-color-error", gold: "--u2-color-warning", green: "--u2-color-success" };
/** Text starts at the body size token --u2-text-md (14 px). Read the live token with tokenPx; this is the fallback. */
export const DEFAULT_TEXT_SIZE = 14;
export const MIN_TEXT_SIZE = 8;
export const MAX_TEXT_SIZE = 72;
/** Line width as a fraction of the surface width (the PDF viewer's 1.5, 3 and 6 pt on a 612 pt page), never thinner than MIN_LINE_PX. */
export const WIDTH_FRACTION: Record<Width, number> = { 1: 0.0025, 2: 0.005, 3: 0.01 };
export const MIN_LINE_PX = 1.5;
export const HIGHLIGHT_FACTOR = 4;
export const HIGHLIGHT_ALPHA = 0.4;
export const MAX_UNDO = 50;
export const MAX_STORED_BYTES = 300_000;
/** A new text box (fractions of the surface). */
export const NEW_TEXT_W = 0.3;
export const MIN_BOX = 0.04;

export const isInk = (m: Mark): m is InkMark => m.kind !== "text";
export const isText = (m: Mark): m is TextMark => m.kind === "text";

/** The line width in pixels on a surface this wide. A highlighter is wider. */
export function lineWidthPx(kind: InkKind, width: Width, surfaceW: number): number {
  const base = Math.max(MIN_LINE_PX, WIDTH_FRACTION[width] * surfaceW);
  return kind === "highlight" ? base * HIGHLIGHT_FACTOR : base;
}

/** "14px" or "14" to 14. Anything else gives the fallback. */
export function parsePx(value: string | null | undefined, fallback: number): number {
  const n = parseFloat(String(value ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** The pixel value of a size token (for example --u2-text-md) as it applies at an element. */
export function tokenPx(from: Element, token: string, fallback: number): number {
  return parsePx(getComputedStyle(from).getPropertyValue(token), fallback);
}

export const clampSize = (n: number) => Math.min(MAX_TEXT_SIZE, Math.max(MIN_TEXT_SIZE, Math.round(n)));

export function nextId(doc: AnnotDoc): number {
  let m = 0;
  for (const list of Object.values(doc)) for (const s of list) m = Math.max(m, s.id);
  return m + 1;
}

export function countMarks(doc: AnnotDoc): number {
  return Object.values(doc).reduce((n, l) => n + l.length, 0);
}

/** A new empty text box with its top-left corner at (x, y), kept inside the surface. */
export function newText(x: number, y: number, colour: Colour, size: number, surfaceW: number, surfaceH: number): Omit<TextMark, "id"> {
  const h = Math.min(1, (size * 1.45 * 2 + 12) / Math.max(1, surfaceH));
  const w = Math.min(1, NEW_TEXT_W);
  return { kind: "text", colour, x: Math.min(1 - w, Math.max(0, x)), y: Math.min(1 - h, Math.max(0, y)), w, h, text: "", size: clampSize(size) };
}
