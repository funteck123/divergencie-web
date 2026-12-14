"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { drawStroke, lineWidthFor, toPicturePoint, type Stroke, type Tool } from "@/ui2/lib/annotate";
import { Button } from "./Button";
import "./ConfirmDialog.css";
import "./AnnotateImage.css";

const TOOLS: { id: Tool; label: string }[] = [{ id: "pen", label: "Pen" }, { id: "box", label: "Box" }, { id: "arrow", label: "Arrow" }, { id: "eraser", label: "Eraser" }];
const MAX_PAGES = 3;
const COLORS = [{ label: "Red", token: "--u2-color-error" }, { label: "Amber", token: "--u2-color-accent" }, { label: "Navy", token: "--u2-color-brand" }];

/** TKT-0459: draw on the picture of a ticket. Save hands back the picture with the drawing on it; Cancel leaves the picture as it was. */
/** The picture with `pages` blank white pages of the same size under it, each divided by a thin line. */
function withPages(img: HTMLImageElement, pages: number): HTMLCanvasElement {
  const base = document.createElement("canvas");
  base.width = img.naturalWidth;
  base.height = img.naturalHeight * (1 + pages);
  const ctx = base.getContext("2d");
  if (!ctx) return base;
  ctx.fillStyle = "#ffffff"; // design-lint: allow
  ctx.fillRect(0, 0, base.width, base.height);
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = "#d6dee7"; // design-lint: allow
  for (let i = 1; i <= pages; i++) ctx.fillRect(0, img.naturalHeight * i, base.width, 2);
  return base;
}

export function AnnotateImage({ src, marks = [], pages: had = 0, onSave, onClose }: { src: string; marks?: Stroke[]; pages?: number; onSave: (dataUrl: string, marks: Stroke[], pages: number) => void; onClose: () => void }) {
  const [pages, setPages] = useState(had);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const picture = useRef<HTMLImageElement | null>(null);
  const drawing = useRef<Stroke | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0]!.token);
  const [strokes, setStrokes] = useState<Stroke[]>(marks); // marks of an earlier save come back as marks, so they can still be rubbed out
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const paint = useCallback((list: Stroke[]) => {
    const img = picture.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !img) return;
    const base = withPages(img, pages);
    if (canvas.height !== base.height) canvas.height = base.height; // changing the size clears it, so it is set before drawing
    ctx.drawImage(base, 0, 0);
    const under = list.some((s) => s.tool === "eraser") ? ctx.createPattern(base, "no-repeat") : null; // the canvas has the picture's own size, so the pattern lines up
    for (const s of list) drawStroke(ctx, s, lineWidthFor(canvas.width), under);
  }, [canvas, pages]);

  useEffect(() => {
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      picture.current = img;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      setReady(true);
    };
    img.onerror = () => setFailed(true);
    img.src = src;
  }, [canvas, src]);

  useEffect(() => { if (ready) paint(strokes); }, [ready, strokes, paint]);

  // TKT-0470: Ctrl+Z (Cmd+Z on a Mac) takes away the last mark, like the Undo button.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setStrokes((s) => s.slice(0, -1));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const at = (e: PointerEvent<HTMLCanvasElement>) => toPicturePoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), e.currentTarget.width, e.currentTarget.height);

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const value = getComputedStyle(e.currentTarget).getPropertyValue(color).trim();
    drawing.current = { tool, color: value, points: [at(e)] };
    paint([...strokes, drawing.current]);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const s = drawing.current;
    if (!s) return;
    s.points = s.tool === "pen" || s.tool === "eraser" ? [...s.points, at(e)] : [s.points[0]!, at(e)];
    paint([...strokes, s]);
  }
  function up() {
    const s = drawing.current;
    drawing.current = null;
    if (s) setStrokes((list) => [...list, s]);
  }

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="u2-portal u2-dialog__overlay" />
        <DialogContent className="u2-portal u2-dialog u2-annotate" aria-describedby={undefined}>
          <Dialog.Title className="u2-dialog__title">Draw on the picture</Dialog.Title>
          <div className="u2-annotate__tools">
            <div className="u2-seg" role="group" aria-label="Tool">
              {TOOLS.map((t) => (
                <button key={t.id} type="button" className="u2-seg__btn" aria-pressed={tool === t.id} data-on={tool === t.id} disabled={t.id === "eraser" && !strokes.length} title={t.id === "eraser" ? "Rubs out your marks, not the picture" : undefined} onClick={() => setTool(t.id)}>{t.label}</button>
              ))}
            </div>
            <div className="u2-seg" role="group" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c.token} type="button" className="u2-seg__btn" aria-pressed={color === c.token} data-on={color === c.token} onClick={() => setColor(c.token)}>
                  <span className="u2-annotate__dot" style={{ background: `var(${c.token})` }} aria-hidden="true" />
                  {c.label}
                </button>
              ))}
            </div>
            <Button size="sm" variant="ghost" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))}>Undo</Button>
            <Button size="sm" variant="ghost" disabled={!strokes.length} onClick={() => setStrokes([])}>Clear</Button>
            <Button size="sm" variant="ghost" disabled={!ready || pages >= MAX_PAGES} onClick={() => setPages((n) => n + 1)}>Add blank page</Button>
          </div>
          {failed && <p role="alert" className="u2-dialog__error">That picture could not be opened.</p>}
          <div className="u2-annotate__stage">
            <canvas ref={setCanvas} className="u2-annotate__canvas" aria-label="Picture to draw on" data-strokes={strokes.length} data-pages={pages} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
          </div>
          <div className="u2-dialog__actions">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!ready} onClick={() => { paint(strokes); if (canvas) onSave(strokes.length || pages ? canvas.toDataURL("image/jpeg", 0.9) : src, strokes, pages); onClose(); }}>Save drawing</Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
