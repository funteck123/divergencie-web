"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/ui2/components/Button";
import { drawStroke, lineWidthFor, toPicturePoint, type Stroke, type Tool } from "@/ui2/lib/annotate";
import { parseStrokes, round4, strokeTouched, toPixels } from "./drawStore";

type Mode = Tool | "erase";

const TOOLS: { id: Mode; label: string }[] = [{ id: "pen", label: "Pen" }, { id: "highlight", label: "Highlighter" }, { id: "box", label: "Box" }, { id: "arrow", label: "Arrow" }, { id: "erase", label: "Eraser" }];
const COLORS = [{ label: "Red", token: "--u2-color-error" }, { label: "Amber", token: "--u2-color-accent" }, { label: "Navy", token: "--u2-color-brand" }, { label: "Green", token: "--u2-color-success" }];

const load = (key: string) => { try { return parseStrokes(window.localStorage.getItem(key)); } catch { return []; } };
const save = (key: string, list: Stroke[]) => {
  try { if (list.length) window.localStorage.setItem(key, JSON.stringify(list)); else window.localStorage.removeItem(key); } catch { /* private mode or full: the marks last for this visit only */ }
};

/** A syllabus picture the person can mark: their marks stay on it, and drawing is only on while they ask for it, so the page still scrolls normally. */
export function DrawableImage({ src, alt, storeKey, className }: { src: string; alt: string; storeKey: string; className?: string }) {
  const [drawing, setDrawing] = useState(false);
  const [tool, setTool] = useState<Mode>("highlight");
  const [color, setColor] = useState(COLORS[1]!.token);
  const [strokes, setStrokes] = useState<Stroke[]>(() => load(storeKey));
  const [size, setSize] = useState({ w: 0, h: 0 });
  const image = useRef<HTMLImageElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const current = useRef<Stroke | null>(null);
  const past = useRef<Stroke[][]>([]); // earlier states of the marks, so Undo also brings back what the eraser took away
  const erasing = useRef(false);

  useEffect(() => {
    const img = image.current;
    if (!img) return;
    const measure = () => setSize({ w: img.clientWidth, h: img.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(img);
    img.addEventListener("load", measure);
    return () => { watch.disconnect(); img.removeEventListener("load", measure); };
  }, []);

  const paint = useCallback((list: Stroke[]) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !size.w) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(size.w * ratio)) c.width = Math.round(size.w * ratio);
    if (c.height !== Math.round(size.h * ratio)) c.height = Math.round(size.h * ratio);
    ctx.clearRect(0, 0, c.width, c.height);
    const style = getComputedStyle(c);
    for (const s of list) drawStroke(ctx, toPixels({ ...s, color: style.getPropertyValue(s.color).trim() }, c.width, c.height), lineWidthFor(c.width));
  }, [size]);
  useEffect(() => { paint(strokes); }, [paint, strokes]);

  const change = useCallback((next: (list: Stroke[]) => Stroke[]) => setStrokes((list) => {
    const n = next(list);
    if (n !== list) { past.current = [...past.current.slice(-49), list]; save(storeKey, n); }
    return n;
  }), [storeKey]);
  const undo = useCallback(() => setStrokes((list) => {
    const prev = past.current.pop();
    if (!prev) return list;
    save(storeKey, prev);
    return prev;
  }), [storeKey]);

  useEffect(() => {
    if (!drawing) return;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
      else if (e.key === "Escape") setDrawing(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [drawing, undo]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = toPicturePoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), 1, 1);
    return { x: round4(p.x), y: round4(p.y) };
  };
  const rub = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = at(e);
    const radius = Math.max(10, size.w * 0.012);
    change((l) => { const keep = l.filter((s) => !strokeTouched(s, p.x, p.y, size.w, size.h, radius)); return keep.length === l.length ? l : keep; });
  };
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "erase") { erasing.current = true; rub(e); return; }
    current.current = { tool, color, points: [at(e)] };
    paint([...strokes, current.current]);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (erasing.current) { rub(e); return; }
    const s = current.current;
    if (!s) return;
    s.points = s.tool === "pen" || s.tool === "highlight" ? [...s.points, at(e)] : [s.points[0]!, at(e)];
    paint([...strokes, s]);
  }
  function up() {
    erasing.current = false;
    const s = current.current;
    current.current = null;
    if (s) change((l) => [...l, s]);
  }

  return (
    <div className="u2-draw">
      <div className="u2-draw__bar" role="toolbar" aria-label={`Drawing tools for ${alt}`}>
        <Button size="sm" variant={drawing ? "primary" : "ghost"} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>{drawing ? "Done drawing" : "Draw on this"}</Button>
        {drawing && (
          <>
            <div className="u2-seg" role="group" aria-label="Tool">
              {TOOLS.map((t) => <button key={t.id} type="button" className="u2-seg__btn" aria-pressed={tool === t.id} data-on={tool === t.id} onClick={() => setTool(t.id)}>{t.label}</button>)}
            </div>
            <div className="u2-seg" role="group" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c.token} type="button" className="u2-seg__btn" aria-pressed={color === c.token} data-on={color === c.token} aria-label={c.label} title={c.label} onClick={() => setColor(c.token)}>
                  <span className="u2-draw__dot" style={{ background: `var(${c.token})` }} aria-hidden="true" />
                </button>
              ))}
            </div>
            <Button size="sm" variant="ghost" onClick={undo}>Undo</Button>
            <Button size="sm" variant="ghost" disabled={!strokes.length} onClick={() => change(() => [])}>Clear</Button>
            <span className="u2-muted u2-draw__note">Saved on this device.</span>
          </>
        )}
      </div>
      <div className="u2-draw__stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by the Syllabus Viewer through our proxy */}
        <img ref={image} className={className} src={src} alt={alt} loading="lazy" />
        <canvas ref={canvas} className="u2-draw__canvas" data-on={drawing} data-strokes={strokes.length} style={{ width: size.w, height: size.h }} aria-label={`Your marks on ${alt}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
    </div>
  );
}
