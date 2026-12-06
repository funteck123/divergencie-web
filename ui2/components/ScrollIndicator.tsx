"use client";

import { useEffect, useRef } from "react";

const HIDE_AFTER_MS = 700; // the thumb stays this long after the last scroll, then fades out
const MIN_THUMB = 28; // px
const MIN_AREA = 120; // px: a scroller shorter than this (a small list box) gets no thumb

/**
 * Owner, 6 Dec 2026: the scrollbars are invisible (base.css), so this paints a very quiet indicator while something scrolls. It is one fixed 3 px thumb that never
 * takes any space: pointer-events none, so no layout change and no sideways scroll. It follows whichever scroller moved last (the page, a table, a sheet), fades in
 * when it moves and out 700 ms after it stops, and is not drawn when the content fits. One capture-phase passive listener serves the whole app.
 */
export function ScrollIndicator() {
  const thumb = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = thumb.current;
    if (!el) return;
    let timer = 0;
    const last = new WeakMap<object, number>();
    const hide = () => { el.dataset.on = "0"; };
    const onScroll = (e: Event) => {
      const t = e.target;
      const isDoc = t === document || t === document.documentElement || t === document.body;
      const node = isDoc ? document.documentElement : t instanceof HTMLElement ? t : null;
      if (!node) return;
      const top = isDoc ? window.scrollY : node.scrollTop;
      if (last.get(node) === top) { last.set(node, top); return; } // a sideways scroll: nothing to show
      last.set(node, top);
      const view = isDoc ? window.innerHeight : node.clientHeight;
      const total = node.scrollHeight;
      if (view < MIN_AREA || total <= view + 1) { hide(); return; }
      const r = isDoc ? { top: 0, right: document.documentElement.clientWidth, height: view } : node.getBoundingClientRect();
      const h = Math.max(MIN_THUMB, Math.round((view / total) * r.height));
      const y = Math.round((top / (total - view)) * (r.height - h));
      el.style.height = `${h}px`;
      el.style.transform = `translate(${Math.round(r.right) - 7}px, ${Math.round(r.top) + y}px)`;
      el.dataset.on = "1";
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, HIDE_AFTER_MS);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => { document.removeEventListener("scroll", onScroll, { capture: true }); window.clearTimeout(timer); };
  }, []);
  return <div ref={thumb} className="u2-scrollind" data-on="0" aria-hidden="true" />;
}
