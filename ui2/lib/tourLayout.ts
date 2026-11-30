// Where the tour note goes. Taken from the FullUnit quick tour (lib/tourLayout.js there). Pure, so it is tested without a browser.
export interface Box { x: number; y: number; w: number; h: number }
export interface Size { w: number; h: number }

/** Below the ringed part, else above, else beside it (wide screens), else on the side with more room. Never off screen. */
export function placeCard({ ring, card, view, gap = 16, margin = 12 }: { ring: Box | null; card: Size; view: Size; gap?: number; margin?: number }): { top: number; left: number } {
  const clampL = (l: number) => Math.max(margin, Math.min(l, view.w - card.w - margin));
  const clampT = (t: number) => Math.max(margin, Math.min(t, view.h - card.h - margin));
  if (!ring) return { top: clampT((view.h - card.h) / 2), left: clampL((view.w - card.w) / 2) };
  const midX = ring.x + ring.w / 2 - card.w / 2;
  const midY = ring.y + ring.h / 2 - card.h / 2;
  const below = ring.y + ring.h + gap;
  const above = ring.y - gap - card.h;
  if (below + card.h <= view.h - margin) return { top: below, left: clampL(midX) };
  if (above >= margin) return { top: above, left: clampL(midX) };
  if (view.w >= 900) {
    const right = ring.x + ring.w + gap;
    const left = ring.x - gap - card.w;
    if (right + card.w <= view.w - margin) return { top: clampT(midY), left: right };
    if (left >= margin) return { top: clampT(midY), left };
  }
  return view.h - (ring.y + ring.h) >= ring.y ? { top: clampT(below), left: clampL(midX) } : { top: clampT(above), left: clampL(midX) };
}

/** The ring around a part: a little air, never taller than `max`, never outside the screen. */
export function ringFor(rect: { left: number; top: number; width: number; height: number }, view: Size, max = 220, air = 6): Box {
  const h = Math.min(rect.height, max) + air * 2;
  const x = Math.max(2, rect.left - air);
  const y = Math.max(2, Math.min(rect.top - air, view.h - h - 2));
  return { x, y, w: Math.min(rect.width + air * 2, view.w - x - 2), h };
}
