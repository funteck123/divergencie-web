"use client";

import { useEffect, useRef } from "react";
import "@/ui2/styles/tokens.css";
import "./ScrollIndicator.css";

const HIDE_AFTER_MS = 700; // the thumb stays this long after the last scroll, then fades out
const MIN_THUMB = 28; // px
const MIN_AREA = 120; // px: a scroller with less room than this along the way it moves (a small list box) gets no thumb
const THICK = 3; // px
const INSET = 7; // px from the edge of the scroller

/** Where the thumb sits along its track, or null when the content fits or the box is too small. */
export function thumbSpan(pos: number, view: number, total: number, track: number): { size: number; at: number } | null {
  if (view < MIN_AREA || total <= view + 1) return null;
  const size = Math.max(MIN_THUMB, Math.round((view / total) * track));
  return { size, at: Math.round((pos / (total - view)) * (track - size)) };
}

/**
 * Owner, 6 Dec 2026: no scrollbar is drawn, so this paints a very quiet indicator while something scrolls; since 1 Jan 2027 on every page, up and down and sideways.
 * Two fixed 3 px thumbs that never take any space: pointer-events none, so no layout change. Each follows whichever scroller moved last (the page, a table, a strip
 * of tabs), fades in when it moves and out 700 ms after it stops, and is not drawn when the content fits. One capture-phase passive listener serves the whole site.
 */
export function ScrollIndicator() {
  const down = useRef<HTMLDivElement>(null);
  const across = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = down.current;
    const h = across.current;
    if (!v || !h) return;
    const timers = new Map<HTMLElement, number>();
    const last = new WeakMap<Element, { top: number; left: number }>();
    const show = (el: HTMLElement, x: number, y: number, width: number, height: number) => {
      Object.assign(el.style, { width: `${width}px`, height: `${height}px`, transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)` });
      el.dataset.on = "1";
      window.clearTimeout(timers.get(el));
      timers.set(el, window.setTimeout(() => { el.dataset.on = "0"; }, HIDE_AFTER_MS));
    };
    const onScroll = (e: Event) => {
      const t = e.target;
      const isDoc = t === document || t === document.documentElement || t === document.body;
      const node = isDoc ? document.documentElement : t instanceof HTMLElement ? t : null;
      if (!node) return;
      const top = isDoc ? window.scrollY : node.scrollTop;
      const left = isDoc ? window.scrollX : node.scrollLeft;
      const before = last.get(node) ?? { top: 0, left: 0 };
      last.set(node, { top, left });
      const viewW = isDoc ? document.documentElement.clientWidth : node.clientWidth;
      const viewH = isDoc ? window.innerHeight : node.clientHeight;
      const r = isDoc ? { top: 0, left: 0, right: viewW, bottom: viewH, width: viewW, height: viewH } : node.getBoundingClientRect();
      if (top !== before.top) {
        const s = thumbSpan(top, viewH, node.scrollHeight, r.height);
        if (s) show(v, r.right - INSET, r.top + s.at, THICK, s.size);
      }
      if (left !== before.left) {
        const s = thumbSpan(left, viewW, node.scrollWidth, r.width);
        // a box that runs on below the window keeps its thumb at the window's edge
        if (s) show(h, r.left + s.at, Math.min(r.bottom, window.innerHeight) - INSET, s.size, THICK);
      }
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => { document.removeEventListener("scroll", onScroll, { capture: true }); timers.forEach((id) => window.clearTimeout(id)); };
  }, []);
  return (
    <>
      <div ref={down} className="u2-portal u2-scrollind" data-on="0" aria-hidden="true" />
      <div ref={across} className="u2-portal u2-scrollind" data-on="0" aria-hidden="true" />
    </>
  );
}
