// Where marks drawn in the viewer before the shared annotation toolkit were kept: this key is the one the toolkit reads them from, once (see pdfLegacy in ui2/components/annotate/store.ts).
// The drawing, undo and saving rules now live in ui2/components/annotate.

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
