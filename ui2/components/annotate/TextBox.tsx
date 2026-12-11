"use client";
// Editing one text box on the surface: type in it, drag the grip to move it, drag the corner to resize it, press the bin to delete it.
// The box is a fraction of the surface, so it stays put when the surface is zoomed. While a box is edited the canvas does not draw it (see AnnotCanvas skipId).
import { useRef, type PointerEvent } from "react";
import { moveRect, resizeRect } from "./geometry";
import type { TextMark } from "./model";
import "./annotate.css";

type Drag = { kind: "move" | "resize"; id: number; x: number; y: number; origin: TextMark };

/** Room for the chip (grip and bin) above the box, in px; below the box when the box is too near the top. */
const CHIP_ROOM = 52;
/** The chip (three 44 px buttons and gaps) is about this wide; a box too near the right edge lines the chip up with its right side instead. */
const CHIP_WIDTH = 150;

function GripIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v18 M3 12h18 M8 7l4-4 4 4 M8 17l4 4 4-4 M7 8l-4 4 4 4 M17 8l4 4-4 4" />
    </svg>
  );
}
function BinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v6 M14 11v6" />
    </svg>
  );
}

export function TextBox({ mark, w, h, textScale = 1, colour, autoFocus, onChange, onDone, onDelete }: {
  mark: TextMark;
  /** Css size of the surface. */
  w: number; h: number;
  textScale?: number;
  /** The css colour of the text (read from the colour token by the canvas). */
  colour: string;
  autoFocus?: boolean;
  onChange: (m: TextMark) => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const drag = useRef<Drag | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  function start(kind: Drag["kind"], e: PointerEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, id: e.pointerId, x: e.clientX, y: e.clientY, origin: mark };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = (e.clientX - d.x) / w, dy = (e.clientY - d.y) / h;
    onChange(d.kind === "move" ? moveRect(d.origin, dx, dy) : resizeRect(d.origin, d.origin.x + d.origin.w + dx, d.origin.y + d.origin.h + dy));
  }
  function end(e: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function type(text: string) {
    const ta = area.current;
    let next: TextMark = { ...mark, text };
    // grow the box downwards when the text no longer fits, so nothing is cut off
    if (ta && ta.scrollHeight > ta.clientHeight + 1) next = { ...next, h: Math.min(1 - mark.y, ta.scrollHeight / h) };
    onChange(next);
  }

  const side = mark.y * h >= CHIP_ROOM ? "above" : "below";
  const align = (1 - mark.x) * w < CHIP_WIDTH && (mark.x + mark.w) * w >= CHIP_WIDTH ? "right" : "left";
  return (
    <div className="u2-annot__text" style={{ left: mark.x * w, top: mark.y * h, width: mark.w * w, height: mark.h * h }} data-text-id={mark.id}>
      <textarea
        ref={area}
        className="u2-annot__textarea"
        aria-label="Text on the page"
        value={mark.text}
        autoFocus={autoFocus}
        style={{ fontSize: `${mark.size * textScale}px`, color: colour }}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onDone(); } }}
      />
      <div className="u2-annot__chip" data-side={side} data-align={align}>
        <button type="button" className="u2-annot__chipbtn" data-kind="move" aria-label="Move the text box" title="Drag to move" onPointerDown={(e) => start("move", e)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><GripIcon /></button>
        <button type="button" className="u2-annot__chipbtn" aria-label="Delete the text box" title="Delete" onClick={onDelete}><BinIcon /></button>
        <button type="button" className="u2-annot__chipbtn" aria-label="Done typing" title="Done" onClick={onDone}>OK</button>
      </div>
      <button type="button" className="u2-annot__resize" aria-label="Resize the text box" title="Drag to resize" onPointerDown={(e) => start("resize", e)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
    </div>
  );
}
