"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { COLOUR_TOKEN, pageFraction, strokeWidthPx, tidyPoints, toBox, type InkColour, type InkWidth, type Stroke, type Tool } from "./annotLogic";

/** The ink settings a new stroke takes. */
export interface Pen { tool: Tool; colour: InkColour; width: InkWidth }

/** The colour of a token as it applies at the canvas (the tokens live on the app's own scope, not on the document root). */
function cssColour(from: Element, c: InkColour): string {
  return getComputedStyle(from).getPropertyValue(COLOUR_TOKEN[c]).trim() || getComputedStyle(from).color;
}

/** Paint strokes onto a canvas of css size w x h (backing store scaled by dpr). Smooth lines through the midpoints of the points. */
function paint(c: HTMLCanvasElement, strokes: readonly Stroke[], w: number, h: number, scale: number, dpr: number) {
  c.width = Math.max(1, Math.floor(w * dpr));
  c.height = Math.max(1, Math.floor(h * dpr));
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    const p = toBox(s.pts, w, h);
    ctx.strokeStyle = cssColour(c, s.colour);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = strokeWidthPx(s, scale);
    if (s.kind === "highlighter") ctx.lineCap = "butt";
    else ctx.lineCap = "round";
    if (p.length === 2) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i + 1 < p.length; i += 2) {
      const mx = (p[i - 2] + p[i]) / 2, my = (p[i - 1] + p[i + 1]) / 2;
      ctx.quadraticCurveTo(p[i - 2], p[i - 1], mx, my);
    }
    ctx.lineTo(p[p.length - 2], p[p.length - 1]);
    ctx.stroke();
  }
}

/**
 * The drawing layer of one page: a highlighter canvas under a pen canvas, both exactly the size of the page. Points are stored as fractions of the page,
 * so a zoom only repaints. The layer lets pointers through (to scroll and pan) unless a drawing tool is on; touch-action is none only then.
 */
export function AnnotLayer({ w, h, scale, strokes, pen, onStroke, onErase, onGestureStart }: {
  w: number; h: number; scale: number; strokes: readonly Stroke[]; pen: Pen;
  onStroke: (s: Omit<Stroke, "id">) => void;
  onErase: (x: number, y: number, aspect: number) => void;
  /** Called once when a drawing or erasing gesture begins, so one undo step covers the whole gesture. */
  onGestureStart: () => void;
}) {
  const hi = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const down = useRef<number | null>(null); // pointer id while a gesture is on
  const drawing = pen.tool === "pen" || pen.tool === "highlighter" || pen.tool === "eraser";
  const dpr = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 2);

  const liveStroke: Stroke | null = live && (pen.tool === "pen" || pen.tool === "highlighter") ? { id: -1, kind: pen.tool, colour: pen.colour, width: pen.width, pts: live } : null;
  const all = liveStroke ? [...strokes, liveStroke] : strokes;
  const highs = all.filter((s) => s.kind === "highlighter");
  const pens = all.filter((s) => s.kind === "pen");
  const hasHigh = highs.length > 0;
  const hasInk = pens.length > 0 || drawing;

  useEffect(() => {
    if (hi.current) paint(hi.current, highs, w, h, scale, dpr);
  });
  useEffect(() => {
    if (ink.current) paint(ink.current, pens, w, h, scale, dpr);
  });

  function point(e: ReactPointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return pageFraction(e.clientX, e.clientY, r);
  }
  function onDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing || down.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = point(e);
    if (!p) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    down.current = e.pointerId;
    onGestureStart();
    if (pen.tool === "eraser") onErase(p[0], p[1], h / w);
    else setLive([p[0], p[1]]);
  }
  function onMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (down.current !== e.pointerId) return;
    // a fast pen or finger reports several points per event: use them all
    const list = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    const events = list.length ? list : [e.nativeEvent];
    const r = e.currentTarget.getBoundingClientRect();
    if (pen.tool === "eraser") {
      for (const ev of events) {
        const p = pageFraction(ev.clientX, ev.clientY, r);
        if (p) onErase(p[0], p[1], h / w);
      }
      return;
    }
    setLive((cur) => {
      const next = cur ? [...cur] : [];
      for (const ev of events) {
        const p = pageFraction(ev.clientX, ev.clientY, r);
        if (p) next.push(p[0], p[1]);
      }
      return next;
    });
  }
  function finish(e: ReactPointerEvent<HTMLCanvasElement>, cancelled: boolean) {
    if (down.current !== e.pointerId) return;
    down.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (pen.tool !== "eraser" && live && !cancelled) {
      const pts = tidyPoints(live);
      if (pts.length >= 2) onStroke({ kind: pen.tool === "highlighter" ? "highlighter" : "pen", colour: pen.colour, width: pen.width, pts });
    }
    setLive(null);
  }

  return (
    <>
      {hasHigh && <canvas ref={hi} className="u2-pdfv__annot u2-pdfv__annot--high" style={{ width: w, height: h }} aria-hidden="true" data-annot="highlighter" />}
      {hasInk && (
        <canvas
          ref={ink}
          className={`u2-pdfv__annot u2-pdfv__annot--ink${drawing ? " u2-pdfv__annot--on" : ""}`}
          data-annot="ink"
          data-tool={pen.tool}
          style={{ width: w, height: h }}
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={(e) => finish(e, false)}
          onPointerCancel={(e) => finish(e, true)}
        />
      )}
    </>
  );
}
