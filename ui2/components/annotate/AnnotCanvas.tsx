"use client";
// The drawing surface: a canvas exactly the size of the page, picture or answer, plus the text box editor. It lets every pointer through (to scroll and pan)
// until a drawing tool is on; touch-action is none only then. A view puts it over its content (position: relative parent) and gives it the marks and the handlers.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { eraserRadiusPx, textAt, tidyPoints, toFraction } from "./geometry";
import { newText, type Colour, type InkMark, type Mark, type NewMark, type Pt, type TextMark, type Tool, type Width } from "./model";
import { paintMarks, readColours, readFont } from "./paint";
import { TextBox } from "./TextBox";
import "./annotate.css";

export interface AnnotCanvasProps {
  /** Css size of the surface in px. */
  w: number; h: number;
  marks: readonly Mark[];
  tool: Tool; colour: Colour; width: Width;
  /** Text size in css px at a text scale of 1. */
  textSize: number;
  /** Multiplies text size (a zoomed PDF page passes its zoom). */
  textScale?: number;
  onBegin: () => void;
  onAdd: (m: NewMark) => void;
  onUpdate: (m: Mark) => void;
  onRemove: (id: number) => void;
  onErase: (at: Pt, w: number, h: number) => void;
}

/** The text box being edited: a new one is only added to the marks when it has text; an old one is updated as it changes. */
type Editing = { mark: TextMark; isNew: boolean };

export function AnnotCanvas(p: AnnotCanvasProps) {
  const { w, h, marks, tool, colour, width, textSize, textScale = 1, onBegin, onAdd, onUpdate, onRemove, onErase } = p;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState<Mark | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [colourCss, setColourCss] = useState("");
  const gesture = useRef<{ id: number; start: Pt; pts: Pt[]; touch?: boolean } | null>(null);
  const penSeen = useRef(false);
  const begun = useRef(false); // an old text box was changed: its undo step is already remembered
  const on = tool !== "pan";
  const dpr = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  const skipId = editing && !editing.isNew ? editing.mark.id : undefined;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    paintMarks(c, live ? [...marks, live] : marks, { w, h, dpr, colour: readColours(c), fontFamily: readFont(c), textScale, skipId });
    if (editing) setColourCss(readColours(c)(editing.mark.colour));
  }, [marks, live, w, h, dpr, textScale, skipId, editing]);

  function commit() {
    if (editing?.isNew && editing.mark.text.trim()) { const { id: _drop, ...rest } = editing.mark; void _drop; onAdd(rest); }
    else if (editing && !editing.isNew && !editing.mark.text.trim()) onRemove(editing.mark.id);
    begun.current = false;
    setEditing(null);
  }
  // leaving the text tool, or an undo that removes the box being edited, ends the edit
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tool is chosen in the toolbar outside this component
    if (tool !== "text" && editing) commit();
  }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps -- runs when the tool changes; commit reads the current editing state
  useEffect(() => {
    if (editing && !editing.isNew && !marks.some((m) => m.id === editing.mark.id)) setEditing(null); // eslint-disable-line react-hooks/set-state-in-effect -- the box was removed from outside (undo)
  }, [marks, editing]);

  const point = (e: PointerEvent<HTMLCanvasElement>) => toFraction(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());

  function change(next: TextMark) {
    setEditing((cur) => (cur ? { ...cur, mark: next } : cur));
    if (editing && !editing.isNew) {
      if (!begun.current) { begun.current = true; onBegin(); }
      onUpdate(next);
    }
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!on || (e.pointerType === "mouse" && e.button !== 0)) return;
    // TKT-0563, palm rejection: once a stylus has touched this surface, fingers and palms no longer draw on it. A palm that landed first gives way to the pen.
    if (e.pointerType === "pen") {
      penSeen.current = true;
      if (gesture.current?.touch) { gesture.current = null; setLive(null); }
    } else if (e.pointerType === "touch" && penSeen.current) return;
    if (gesture.current) return;
    const pt = point(e);
    if (!pt) return;
    e.preventDefault();
    if (tool === "text") {
      commit();
      const hit = textAt(marks, pt, w, h);
      if (hit) setEditing({ mark: hit, isNew: false });
      else setEditing({ mark: { ...newText(pt.x, pt.y, colour, textSize, w, h), id: -1 }, isNew: true });
      return;
    }
    if (editing) commit();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id: e.pointerId, start: pt, pts: [pt], touch: e.pointerType === "touch" };
    if (tool === "eraser") { onBegin(); onErase(pt, w, h); return; }
    setLive(draft([pt]));
  }
  function draft(pts: Pt[]): Mark {
    const kind = tool === "highlight" || tool === "box" || tool === "arrow" ? tool : "pen";
    return { id: -1, kind, colour, width, pts };
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    // a fast pen or finger reports several points per event: use them all
    const list = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    const events = list.length ? list : [e.nativeEvent];
    const pts = events.map((ev) => toFraction(ev.clientX, ev.clientY, r)).filter((q): q is Pt => !!q);
    if (tool === "eraser") { for (const q of pts) onErase(q, w, h); return; }
    if (tool === "box" || tool === "arrow") g.pts = [g.start, pts[pts.length - 1] ?? g.pts[g.pts.length - 1] ?? g.start];
    else g.pts = [...g.pts, ...pts];
    setLive(draft(g.pts));
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, cancelled: boolean) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setLive(null);
    if (cancelled || tool === "eraser") return;
    const pts = tidyPoints(g.pts);
    const shape = tool === "box" || tool === "arrow";
    // a box or arrow that is only a tap is not a shape
    if (shape && (pts.length < 2 || Math.hypot((pts[1]!.x - pts[0]!.x) * w, (pts[1]!.y - pts[0]!.y) * h) < eraserRadiusPx(w) / 2)) return;
    const { id: _drop, ...m } = draft(pts) as InkMark;
    void _drop;
    onAdd(m);
  }

  return (
    <div className="u2-annot" style={{ width: w, height: h }}>
      <canvas
        ref={canvas}
        className="u2-annot__canvas"
        style={{ width: w, height: h }}
        data-on={on}
        data-tool={tool}
        data-marks={marks.length}
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
      />
      {editing && tool === "text" && (
        <TextBox
          key={editing.mark.id}
          mark={editing.mark}
          w={w}
          h={h}
          textScale={textScale}
          colour={colourCss}
          autoFocus
          onChange={change}
          onDone={commit}
          onDelete={() => { if (!editing.isNew) onRemove(editing.mark.id); begun.current = false; setEditing(null); }}
        />
      )}
    </div>
  );
}

