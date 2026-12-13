// Saving the marks of a document, behind an interface so the place can change later (this device now, the server next).
// Only the localStorage version exists today. Old marks from the syllabus (drawStore) and the PDF viewer (annotLogic) are read, once and one way, by the loaders below.
import { COLOURS, DEFAULT_SCOPE, DEFAULT_WIDTH, MAX_STORED_BYTES, WIDTHS, clampSize, countMarks, type AnnotDoc, type Colour, type InkKind, type InkMark, type Mark, type Pt } from "./model";
import { tidyPoints } from "./geometry";

/** Where a person's marks are kept. Both calls are async so a server can stand behind it without changing the callers. */
export interface AnnotStore {
  load(key: string, legacy?: readonly LegacySource[]): Promise<AnnotDoc>;
  save(key: string, doc: AnnotDoc): Promise<void>;
}
/** The part of localStorage the store uses (so a test can pass a plain object). */
export interface KeyValue { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
/** Old marks kept under another key in another format. */
export interface LegacySource { key: string; parse: (raw: string) => AnnotDoc }

export const STORE_PREFIX = "u2annot:";
const FORMAT = 2;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const frac = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;
const pt = (p: unknown): p is Pt => !!p && frac((p as Pt).x) && frac((p as Pt).y);
const INK = new Set<string>(["pen", "highlight", "box", "arrow"]);

/** One mark read back from saved data, or null when it is broken (it is then dropped, never an error). */
export function parseMark(m: unknown): Mark | null {
  const t = m as { id?: number; kind?: string; colour?: Colour; width?: number; pts?: unknown[]; x?: number; y?: number; w?: number; h?: number; text?: string; size?: number } | null;
  if (!t || !Number.isInteger(t.id) || !COLOURS.includes(t.colour as Colour)) return null;
  if (t.kind === "text") {
    if (!frac(t.x) || !frac(t.y) || !frac(t.w) || !frac(t.h) || typeof t.text !== "string" || !num(t.size)) return null;
    return { id: t.id!, kind: "text", colour: t.colour!, x: t.x, y: t.y, w: t.w, h: t.h, text: t.text, size: clampSize(t.size) };
  }
  if (!INK.has(String(t.kind)) || !WIDTHS.includes(t.width as never) || !Array.isArray(t.pts) || !t.pts.length || !t.pts.every(pt)) return null;
  return { id: t.id!, kind: t.kind as InkKind, colour: t.colour!, width: t.width as InkMark["width"], pts: t.pts as Pt[] };
}

export function parseDoc(raw: string | null): AnnotDoc {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as { v?: number; scopes?: Record<string, unknown> };
    if (data?.v !== FORMAT || !data.scopes || typeof data.scopes !== "object") return {};
    const out: AnnotDoc = {};
    for (const [scope, list] of Object.entries(data.scopes)) {
      if (!Array.isArray(list)) continue;
      const marks = list.map(parseMark).filter((m): m is Mark => !!m);
      if (marks.length) out[scope] = marks;
    }
    return out;
  } catch {
    return {};
  }
}

export const serializeDoc = (doc: AnnotDoc): string => JSON.stringify({ v: FORMAT, scopes: doc });

/** Drop the oldest marks (lowest id) until the saved text fits in maxBytes. */
export function capToBytes(doc: AnnotDoc, maxBytes = MAX_STORED_BYTES): AnnotDoc {
  let cur = doc;
  while (serializeDoc(cur).length > maxBytes && countMarks(cur) > 0) {
    let oldest: { scope: string; id: number } | null = null;
    for (const [scope, list] of Object.entries(cur)) for (const m of list) if (!oldest || m.id < oldest.id) oldest = { scope, id: m.id };
    if (!oldest) break;
    const o = oldest;
    const list = (cur[o.scope] ?? []).filter((m) => m.id !== o.id);
    cur = { ...cur };
    if (list.length) cur[o.scope] = list;
    else delete cur[o.scope];
  }
  return cur;
}

// --- the two old formats, read one way ---

const SYLLABUS_COLOUR: Record<string, Colour> = { "--u2-color-error": "red", "--u2-color-accent": "gold", "--u2-color-brand": "navy", "--u2-color-success": "green" };

/** Marks drawn on a syllabus picture before the toolkit: a list of { tool, color: "--u2-color-...", points: [{x, y}] }. They land in one scope, with new ids; the amber accent becomes gold. */
export function fromSyllabus(raw: string | null): AnnotDoc {
  if (!raw) return {};
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return {};
    const marks: Mark[] = [];
    for (const s of list as Array<{ tool?: string; color?: string; points?: unknown }>) {
      if (!s || !INK.has(String(s.tool)) || !Array.isArray(s.points) || !s.points.length || !s.points.every(pt)) continue;
      marks.push({ id: marks.length + 1, kind: s.tool as InkKind, colour: SYLLABUS_COLOUR[String(s.color)] ?? "navy", width: DEFAULT_WIDTH, pts: tidyPoints(s.points as Pt[]) });
    }
    return marks.length ? { [DEFAULT_SCOPE]: marks } : {};
  } catch {
    return {};
  }
}

/** Marks drawn in the PDF viewer before the toolkit: { v: 1, pages: { "3": [{ id, kind: "pen"|"highlighter", colour, width, pts: [x0, y0, x1, y1 ...] }] } }. Page numbers become scopes. */
export function fromPdfViewer(raw: string | null): AnnotDoc {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as { v?: number; pages?: Record<string, unknown> };
    if (data?.v !== 1 || !data.pages || typeof data.pages !== "object") return {};
    const out: AnnotDoc = {};
    for (const [page, list] of Object.entries(data.pages)) {
      if (!Number.isInteger(Number(page)) || Number(page) < 1 || !Array.isArray(list)) continue;
      const marks: Mark[] = [];
      for (const s of list as Array<{ id?: number; kind?: string; colour?: string; width?: number; pts?: unknown }>) {
        if (!s || !Number.isInteger(s.id) || (s.kind !== "pen" && s.kind !== "highlighter") || !COLOURS.includes(s.colour as Colour) || !WIDTHS.includes(s.width as never)) continue;
        const flat = s.pts;
        if (!Array.isArray(flat) || flat.length < 2 || flat.length % 2 !== 0 || !flat.every(frac)) continue;
        const pts: Pt[] = [];
        for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i] as number, y: flat[i + 1] as number });
        marks.push({ id: s.id!, kind: s.kind === "highlighter" ? "highlight" : "pen", colour: s.colour as Colour, width: s.width as InkMark["width"], pts });
      }
      if (marks.length) out[page] = marks;
    }
    return out;
  } catch {
    return {};
  }
}

/** Where the old marks sit: the syllabus key is drawKey(...) of drawStore.ts, the PDF key is docKey(...) of annotLogic.ts. */
export const syllabusLegacy = (oldKey: string): LegacySource => ({ key: oldKey, parse: fromSyllabus });
export const pdfLegacy = (oldKey: string): LegacySource => ({ key: oldKey, parse: fromPdfViewer });

/**
 * Marks kept on this device. Reads the old keys only when the new key has never been written, and never changes or deletes them.
 * A person who clears marks leaves an empty saved document behind (once anything was saved), so old marks do not come back on the next visit.
 */
export class LocalAnnotStore implements AnnotStore {
  private readonly fromLegacy = new Set<string>();
  /** `maxBytes`: how much one document may take before its oldest marks are dropped (handwriting needs more than a drawing on a picture). */
  constructor(private readonly kv: KeyValue | null = typeof window === "undefined" ? null : safeLocal(), private readonly maxBytes: number = MAX_STORED_BYTES) {}

  async load(key: string, legacy: readonly LegacySource[] = []): Promise<AnnotDoc> {
    try {
      const raw = this.kv?.getItem(STORE_PREFIX + key) ?? null;
      if (raw !== null && isDoc(raw)) return parseDoc(raw);
      for (const src of legacy) {
        const old = src.parse(this.kv?.getItem(src.key) ?? "");
        if (countMarks(old)) { this.fromLegacy.add(key); return old; }
      }
    } catch { /* blocked storage: start empty */ }
    return {};
  }

  async save(key: string, doc: AnnotDoc): Promise<void> {
    try {
      if (!this.kv) return;
      const has = this.kv.getItem(STORE_PREFIX + key) !== null;
      if (countMarks(doc) === 0 && !has && !this.fromLegacy.has(key)) return; // nothing was ever saved: keep it that way
      // an empty document is kept as an empty document (not removed): a copy of old marks that was cleared must not let the old key show them again
      this.kv.setItem(STORE_PREFIX + key, serializeDoc(capToBytes(doc, this.maxBytes)));
    } catch { /* storage full or blocked: drawing still works for this visit */ }
  }
}

/** Is this saved text a document of the current format (even an empty one)? */
function isDoc(raw: string): boolean {
  try { const d = JSON.parse(raw) as { v?: number; scopes?: unknown }; return d?.v === FORMAT && !!d.scopes && typeof d.scopes === "object"; } catch { return false; }
}

function safeLocal(): KeyValue | null {
  try { return window.localStorage; } catch { return null; }
}

