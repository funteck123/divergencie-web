"use client";
// The one annotation toolbar. Order: tools (pen, highlighter, box, arrow, text, eraser), history (undo, clear), colours, widths.
// Every control is the control height (44 px on a phone), so a finger can hit it. Spacing and sizes come from tokens only: see annotate.css.
import { COLOURS, WIDTHS, type Colour, type MarkTool, type Tool, type Width } from "./model";
import "./annotate.css";

const LABEL: Record<Tool, string> = { pan: "Pan and scroll", pen: "Pen", highlight: "Highlighter", box: "Box", arrow: "Arrow", text: "Text", eraser: "Eraser" };
const COLOUR_LABEL: Record<Colour, string> = { navy: "Navy", red: "Red", gold: "Gold", green: "Green" };
/** Line icons: 24 box, 2 stroke, round (same style as the viewer's camera icon). */
const ICON: Record<Tool | "undo" | "clear", string> = {
  pan: "M18 11V6a2 2 0 0 0-4 0v5 M14 10V4a2 2 0 0 0-4 0v6 M10 10.5V6a2 2 0 0 0-4 0v8 M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3.4 16a2 2 0 0 1 3-2.7L8 15",
  pen: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  highlight: "M9 11l-6 6v3h9l3-3 M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4",
  box: "M4 6h16v12H4z",
  arrow: "M5 19L19 5 M9 5h10v10",
  text: "M5 6V4h14v2 M12 4v16 M9 20h6",
  eraser: "M20 20H7L3 16a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l6 6a1 1 0 0 1 0 1.4L12 20 M18 13.3 11.7 7",
  undo: "M3 7v6h6 M3.5 13A9 9 0 1 0 6 6.7L3 9",
  clear: "M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v6 M14 11v6",
};
const TOOL_ORDER: readonly MarkTool[] = ["pen", "highlight", "box", "arrow", "text", "eraser"];

export function Icon({ name }: { name: Tool | "undo" | "clear" }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON[name]} />
    </svg>
  );
}

export interface ToolbarProps {
  tool: Tool; onTool: (t: Tool) => void;
  colour: Colour; onColour: (c: Colour) => void;
  width: Width; onWidth: (w: Width) => void;
  canUndo: boolean; onUndo: () => void;
  canClear: boolean; onClear: () => void;
  /** Offer Pan first (a view that scrolls or zooms, like the PDF viewer). */
  withPan?: boolean;
  /** What the toolbar is for, read out by a screen reader. */
  label?: string;
  /** What Clear removes, used in its label ("this page", "everything"). */
  clearLabel?: string;
  className?: string;
  /** Show only these tools, in this order (a view that needs just a pen and an eraser). Default: all of them. */
  tools?: readonly Tool[];
  /** Show only these colours. Default: all of them. */
  colours?: readonly Colour[];
}

export function Toolbar(p: ToolbarProps) {
  const base: readonly Tool[] = p.tools ?? TOOL_ORDER;
  const tools: readonly Tool[] = p.withPan && !base.includes("pan") ? ["pan", ...base] : base;
  const colours = p.colours ?? COLOURS;
  const clear = p.clearLabel ?? "Clear all marks";
  return (
    <div className={`u2-annot__bar${p.className ? ` ${p.className}` : ""}`} role="toolbar" aria-label={p.label ?? "Annotation tools"}>
      <div className="u2-annot__group" role="group" aria-label="Tool">
        {tools.map((t) => (
          <button key={t} type="button" className="u2-annot__btn" aria-pressed={p.tool === t} aria-label={LABEL[t]} title={LABEL[t]} data-tool={t} onClick={() => p.onTool(t)}>
            <Icon name={t} />
          </button>
        ))}
      </div>
      <span className="u2-annot__sep" aria-hidden="true" />
      <div className="u2-annot__group" role="group" aria-label="History">
        <button type="button" className="u2-annot__btn" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo}><Icon name="undo" /></button>
        <button type="button" className="u2-annot__btn" aria-label={clear} title={clear} disabled={!p.canClear} onClick={p.onClear}><Icon name="clear" /></button>
      </div>
      <span className="u2-annot__sep" aria-hidden="true" />
      <div className="u2-annot__group" role="group" aria-label="Colour">
        {colours.map((c) => (
          <button key={c} type="button" className="u2-annot__btn u2-annot__btn--plain" aria-pressed={p.colour === c} aria-label={`Colour ${COLOUR_LABEL[c]}`} title={COLOUR_LABEL[c]} data-colour={c} onClick={() => p.onColour(c)}>
            <span className={`u2-annot__dot u2-annot__dot--${c}`} aria-hidden="true" />
          </button>
        ))}
      </div>
      <span className="u2-annot__sep" aria-hidden="true" />
      <div className="u2-annot__group" role="group" aria-label="Width">
        {WIDTHS.map((w) => (
          <button key={w} type="button" className="u2-annot__btn" aria-pressed={p.width === w} aria-label={`Width ${w} of 3`} title={`Width ${w} of 3`} data-width={w} onClick={() => p.onWidth(w)}>
            <span className={`u2-annot__nib u2-annot__nib--${w}`} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
