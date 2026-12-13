"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/ui2/components/Button";
import { AnnotCanvas, LocalAnnotStore, Toolbar, useAnnotations } from "@/ui2/components/annotate";
import type { Colour, Tool } from "@/ui2/components/annotate";
import { INK_STORE_BYTES, MAX_PAGES, PAGE_ASPECT, SHEET_SCOPE, hashMarks, pagesKey, sheetHeight, type InkAnswer } from "./handwritingExport";
import "./solver.css";

const TOOLS: readonly Tool[] = ["pan", "pen", "eraser"];
const COLOURS: readonly Colour[] = ["navy", "red"];
// handwriting is many strokes, so it may take more of the device's storage than a drawing on a picture
const STORE = new LocalAnnotStore(undefined, INK_STORE_BYTES);

function readPages(docKey: string): number {
  try { const n = Number(window.localStorage.getItem(pagesKey(docKey))); return n >= 1 && n <= MAX_PAGES ? n : 1; } catch { return 1; }
}

/**
 * Test mode: write the answer by hand. A white sheet with the toolkit's pen and eraser; the marks stay on this device and are reported upward
 * (`onInk`) as they change, so the quiz screen can turn them into the picture it sends to the grader. The screen keeps the ink when this pad goes away (the exam ends).
 */
export function HandwritingPad({ docKey, q, onInk }: { docKey: string; q: string; onInk: (q: string, ink: InkAnswer | null) => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [pages, setPages] = useState(() => readPages(docKey));
  const [active, setActive] = useState(false); // Ctrl+Z only undoes this sheet while the person is working on it (a page can hold several)
  const a = useAnnotations({ docKey, store: STORE, initialTool: "pen", undoKey: active });
  const marks = a.marksOf(SHEET_SCOPE);
  const aspect = PAGE_ASPECT * pages;
  const sig = useMemo(() => hashMarks(marks), [marks]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setActive(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const { ready } = a;
  useEffect(() => { if (ready) onInk(q, marks.length ? { marks, aspect, sig } : null); }, [ready, marks, aspect, sig, q, onInk]);

  function taller() {
    if (pages >= MAX_PAGES) return;
    a.rescale(SHEET_SCOPE, pages / (pages + 1)); // every stroke stays where it was on the paper
    try { window.localStorage.setItem(pagesKey(docKey), String(pages + 1)); } catch { /* private mode: lasts for this visit */ }
    setPages(pages + 1);
  }

  return (
    <div className="u2-hw" ref={box} onPointerDownCapture={() => setActive(true)}>
      <Toolbar
        label={`Handwriting tools for question ${q}`} clearLabel="Clear the sheet"
        tools={TOOLS} colours={COLOURS}
        tool={a.tool} onTool={a.setTool} colour={a.colour} onColour={a.setColour} width={a.width} onWidth={a.setWidth}
        canUndo={a.canUndo} onUndo={a.undo} canClear={marks.length > 0} onClear={() => a.clear(SHEET_SCOPE)}
      />
      <div className="u2-hw__sheet" data-testid={`handwriting-sheet-${q}`} role="group" aria-label={`Handwriting sheet for question ${q}`} style={{ height: sheetHeight(width || 1, pages) }}>
        {width > 0 && (
          <div className="u2-hw__layer">
            <AnnotCanvas w={width} h={sheetHeight(width, pages)} marks={marks} tool={a.tool} colour={a.colour} width={a.width} textSize={a.textSize} {...a.handlersFor(SHEET_SCOPE)} />
          </div>
        )}
      </div>
      <div className="u2-rowactions">
        <Button size="sm" variant="ghost" disabled={pages >= MAX_PAGES} onClick={taller}>Taller sheet</Button>
        <span className="u2-muted">Saved on this device. Your answer is read from a picture of this sheet.</span>
      </div>
    </div>
  );
}
