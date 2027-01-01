"use client";
import { useEffect, type RefObject } from "react";

// TKT-0541: scrollbars are invisible, so a strip that scrolls sideways (the section tabs) scrolls by itself while a mouse rests near its left or right edge:
// the nearer the edge, the faster. Touch and keyboard scrolling are unchanged; a strip that fits does nothing.
const ZONE = 72;      // px from an edge where scrolling starts
const MAX_SPEED = 14; // px per frame at the very edge

/** How far to scroll this frame: negative near the left edge, positive near the right, 0 elsewhere. */
export function edgeSpeed(x: number, width: number): number {
  if (width <= ZONE * 2) return 0;
  if (x < ZONE) return -Math.ceil(MAX_SPEED * (1 - Math.max(0, x) / ZONE));
  if (x > width - ZONE) return Math.ceil(MAX_SPEED * (1 - Math.max(0, width - x) / ZONE));
  return 0;
}

// `shown`: pass false while the element is not on the page yet (a table still loading), so the listeners are attached when it appears.
export function useEdgeScroll(ref: RefObject<HTMLElement | null>, shown = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let speed = 0;
    let raf = 0;
    const tick = () => {
      const max = el.scrollWidth - el.clientWidth;
      if (speed !== 0 && max > 0) {
        const next = Math.min(max, Math.max(0, el.scrollLeft + speed));
        if (next === el.scrollLeft) speed = 0; else el.scrollLeft = next;
      }
      raf = speed !== 0 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || el.scrollWidth <= el.clientWidth) { speed = 0; return; }
      const r = el.getBoundingClientRect();
      speed = edgeSpeed(e.clientX - r.left, r.width);
      if (speed !== 0 && !raf) raf = requestAnimationFrame(tick);
    };
    const stop = () => { speed = 0; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", stop);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", stop); if (raf) cancelAnimationFrame(raf); };
  }, [ref, shown]);
}
