"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button, LinkButton } from "@/ui2/components/Button";
import { ReportIssueDialog } from "@/ui2/components/ReportIssue";
import { captureScreen, SKIP_ATTRIBUTE } from "@/ui2/lib/captureScreen";
import { collectTicketMeta } from "@/ui2/lib/ticketMeta";
import { pdfFileName } from "@/ui2/features/solver/solverLogic";
import { annotatePdf } from "./exportPdf";
import { fetchFile, saveFile } from "./fetchFile";
import { AnnotLayer, type Pen } from "./AnnotLayer";
import { annReduce, COLOUR_TOKEN, COLOURS, countStrokes, docKey, loadAnnotations, saveAnnotations, WIDTHS, type Annotations, type AnnState, type InkColour, type InkWidth, type Stroke, type Tool } from "./annotLogic";
import { clampPage, clampScale, downloadLabel, fitWidthScale, loadErrorMessage, openingScale, pageLabel, pagesToRender, stepScale } from "./viewerLogic";
import "./viewer.css";

// pdf.js (the legacy build, which also runs on older phones) is loaded only when a viewer opens, and its worker is our own static file.
type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;
type PdfPage = import("pdfjs-dist").PDFPageProxy;
const WORKER_SRC = "/ui2/pdf/pdf.worker.min.mjs";

async function openDocument(bytes: Uint8Array): Promise<PdfDoc> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
  return pdfjs.getDocument({ data: bytes.slice() }).promise; // a copy: pdf.js takes ownership of what it is given, and Save needs the original
}

/** One page: an empty box of the right size until it is near the screen, then a canvas. Pages far away give their canvas back. */
interface Marks {
  strokes: Annotations;
  pen: Pen;
  onStroke: (page: number, s: Omit<Stroke, "id">) => void;
  onErase: (page: number, x: number, y: number, aspect: number) => void;
  onGestureStart: () => void;
}

function PageView({ doc, number, scale, active, firstSize, onSeen, marks }: { doc: PdfDoc; number: number; scale: number; active: boolean; firstSize: { w: number; h: number }; onSeen: (n: number, seen: boolean) => void; marks: Marks }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => onSeen(number, e.isIntersecting)), { rootMargin: "300px 0px" });
    io.observe(el);
    return () => {
      io.disconnect();
      onSeen(number, false);
    };
  }, [number, onSeen]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (!active) {
      c.width = 0;
      c.height = 0;
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    void (async () => {
      try {
        const page: PdfPage = await doc.getPage(number);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const css = page.getViewport({ scale });
        const view = page.getViewport({ scale: scale * dpr });
        c.width = Math.floor(view.width);
        c.height = Math.floor(view.height);
        setSize({ w: css.width, h: css.height });
        const ctx = c.getContext("2d");
        if (!ctx) return;
        task = page.render({ canvas: c, canvasContext: ctx, viewport: view });
        await task.promise;
      } catch {
        /* a cancelled draw (zoom changed, page scrolled away) is normal; a real failure leaves the empty box */
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, number, scale, active]);
  const w = size ? size.w : firstSize.w * scale;
  const h = size ? size.h : firstSize.h * scale;
  return (
    <div ref={box} className="u2-pdfv__page" data-page={number} style={{ width: w, height: h }}>
      <canvas ref={canvas} style={{ width: w, height: h }} aria-label={`Page ${number}`} role="img" />
      {active && (
        <AnnotLayer w={w} h={h} scale={scale} strokes={marks.strokes[number] ?? []} pen={marks.pen} onStroke={(st) => marks.onStroke(number, st)} onErase={(x, y, a) => marks.onErase(number, x, y, a)} onGestureStart={marks.onGestureStart} />
      )}
    </div>
  );
}

const TOOL_LABEL: Record<Tool, string> = { pan: "Pan and scroll", pen: "Pen", highlighter: "Highlighter", eraser: "Eraser" };
/** Line icons in the same style as the camera icon (24 box, 2 stroke, round). */
const ICONS = {
  pan: "M18 11V6a2 2 0 0 0-4 0v5 M14 10V4a2 2 0 0 0-4 0v6 M10 10.5V6a2 2 0 0 0-4 0v8 M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3.4 16a2 2 0 0 1 3-2.7L8 15",
  pen: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  highlighter: "M9 11l-6 6v3h9l3-3 M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4",
  eraser: "M20 20H7L3 16a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l6 6a1 1 0 0 1 0 1.4L12 20 M18 13.3 11.7 7",
  undo: "M3 7v6h6 M3.5 13A9 9 0 1 0 6 6.7L3 9",
  clear: "M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v6 M14 11v6",
} as const;
function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export interface PdfViewerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Same-origin address of the PDF. */
  url: string;
  /** What the document is called: shown on top and used as the saved file name. */
  title: string;
}

/**
 * The in-house PDF viewer (TKT-0426): opens full screen from "View notes", downloads the whole file first (with the size shown), then shows it page by page
 * with a page box, zoom and fit to width. Back, the Escape key and the phone's own back button close it; Save keeps a copy; the camera reports a problem.
 */
export function PdfViewer({ open, onOpenChange, url, title }: PdfViewerProps) {
  // The phone's back button (and the browser's) closes the viewer instead of leaving the page behind it.
  const close = useRef(onOpenChange);
  useEffect(() => { close.current = onOpenChange; });
  const leaving = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    window.clearTimeout(leaving.current); // reopened at once (development mounts effects twice): keep the entry we already have
    if (!window.history.state?.u2pdf) window.history.pushState({ ...window.history.state, u2pdf: true }, "");
    const back = () => close.current(false);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      // closed from inside: take our own history entry away again
      leaving.current = window.setTimeout(() => { if (window.history.state?.u2pdf) window.history.back(); }, 0);
    };
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <DialogContent className="u2-portal u2-pdfv" aria-describedby={undefined}>
          {open && <Inner url={url} title={title} onClose={() => onOpenChange(false)} />}
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Inner({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [got, setGot] = useState<{ loaded: number; total: number }>({ loaded: 0, total: 0 });
  const [bytes, setBytes] = useState<Uint8Array<ArrayBuffer> | null>(null);
  const [report, setReport] = useState<{ key: number; shot: string | null; meta: Record<string, unknown> } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [savingMarks, setSavingMarks] = useState(false);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [firstSize, setFirstSize] = useState({ w: 612, h: 792 });
  const [total, setTotal] = useState<number | null>(null);
  const [visible, setVisible] = useState<Set<number>>(new Set([1]));
  const [typed, setTyped] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  // Annotate: the tool (pan is the default, so reading and scrolling are never blocked), the ink, the strokes and the undo steps.
  const [annotOpen, setAnnotOpen] = useState(false);
  const [tool, setTool] = useState<Tool>("pan");
  const [colour, setColour] = useState<InkColour>("navy");
  const [width, setWidth] = useState<InkWidth>(2);
  const key = docKey(url, title);
  const [ann, dispatch] = useReducer(annReduce, undefined, (): AnnState => ({ marks: loadAnnotations(typeof window === "undefined" ? null : window.localStorage, key), past: [] }));
  const marks = ann.marks;
  const undoCount = ann.past.length;
  useEffect(() => {
    saveAnnotations(window.localStorage, key, marks); // a stroke is saved the moment it is finished, so closing at once loses nothing
  }, [marks, key]);
  useEffect(() => {
    let alive = true;
    let opened: PdfDoc | null = null;
    const stop = new AbortController();
    fitted.current = false;
    void (async () => {
      try {
        setError(null);
        setGot({ loaded: 0, total: 0 });
        const file = await fetchFile(url, (loaded, total) => alive && setGot({ loaded, total }), stop.signal);
        if (!alive) return;
        setBytes(file);
        const d = await openDocument(file);
        if (!alive) return void d.destroy();
        opened = d;
        const first = await d.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (!alive) return;
        setFirstSize({ w: vp.width, h: vp.height });
        setTotal(d.numPages);
        if (!fitted.current) {
          fitted.current = true;
          setScale(openingScale(vp.width, vp.height, (scroller.current?.clientWidth ?? 0) - 24, (scroller.current?.clientHeight ?? 0) - 24));
        }
        setDoc(d);
      } catch (e) {
        if (alive) setError(loadErrorMessage(e));
      }
    })();
    return () => {
      alive = false;
      stop.abort();
      void opened?.destroy();
    };
  }, [url, attempt]);

  const seen = useCallback((n: number, isSeen: boolean) => {
    setVisible((prev) => {
      if (prev.has(n) === isSeen) return prev;
      const next = new Set(prev);
      if (isSeen) next.add(n);
      else next.delete(n);
      return next;
    });
  }, []);

  const current = visible.size ? Math.min(...visible) : 1;
  const active = new Set(total ? pagesToRender([...visible], total) : []);
  function goTo(n: number) {
    const target = clampPage(n, total ?? 0, current);
    scroller.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ block: "start" });
  }
  const gestureStart = useCallback(() => dispatch({ type: "begin" }), []);
  const addMark = useCallback((page: number, st: Omit<Stroke, "id">) => dispatch({ type: "stroke", page, stroke: st }), []);
  const eraseMark = useCallback((page: number, x: number, y: number, aspect: number) => dispatch({ type: "erase", page, x, y, aspect }), []);
  const doUndo = () => dispatch({ type: "undo" });
  const doClearPage = () => dispatch({ type: "clear", page: current });
  function chooseTool(t: Tool) {
    setTool(t);
  }
  function toggleAnnotate() {
    setAnnotOpen((o) => {
      if (o) setTool("pan"); // closing the group puts the viewer back to plain reading
      return !o;
    });
  }

  // Mouse pan: drag the page with the mouse (grab cursor) when it is wider than the window. Only the mouse, only in Pan mode; touch scrolls natively,
  // and the toolbar sits outside this box so its clicks are never taken.
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  function panDown(e: ReactPointerEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    el.focus({ preventScroll: true }); // arrow keys, Page Up and Page Down then scroll it
    if (tool !== "pan" || e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea, progress")) return;
    pan.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
    el.dataset.panning = "1";
  }
  function panMove(e: ReactPointerEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const p = pan.current;
    if (!p) {
      el.dataset.pan = tool === "pan" && el.scrollWidth > el.clientWidth ? "1" : "0";
      return;
    }
    if (p.id !== e.pointerId) return;
    el.scrollLeft = p.left - (e.clientX - p.x);
    el.scrollTop = p.top - (e.clientY - p.y);
  }
  function panEnd(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pan.current || pan.current.id !== e.pointerId) return;
    pan.current = null;
    delete e.currentTarget.dataset.panning;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  // Once the file is shown, put the keyboard on the pages so the arrow keys work at once.
  useEffect(() => {
    if (doc) scroller.current?.focus({ preventScroll: true });
  }, [doc]);
  const pen: Pen = { tool, colour, width };

  function fit() {
    setScale(fitWidthScale(firstSize.w, (scroller.current?.clientWidth ?? 0) - 24));
  }

  async function takeReport() {
    const meta = collectTicketMeta();
    const shot = await captureScreen();
    setReport((r) => ({ key: (r?.key ?? 0) + 1, shot, meta }));
  }
  const name = pdfFileName(title);
  const markCount = countStrokes(marks);
  /** TKT-0544: the file with the pen, highlighter and ink drawn into it. The original file is never changed. */
  async function saveWithMarks() {
    if (!bytes || savingMarks) return;
    setSavingMarks(true);
    setSaveNote(null);
    try {
      const from = scroller.current ?? document.body; // the colour tokens live on the app's own scope, as in the drawing layer
      const css = getComputedStyle(from);
      const out = await annotatePdf(bytes, marks, (c) => css.getPropertyValue(COLOUR_TOKEN[c]).trim() || css.color);
      await saveFile(out, name.replace(/\.pdf$/i, "") + " (with my marks).pdf");
    } catch {
      setSaveNote("Could not add your marks to the file. Use Save for the original.");
    } finally {
      setSavingMarks(false);
    }
  }

  return (
    <>
      <div className="u2-pdfv__bar">
        <Button size="sm" variant="ghost" onDark onClick={onClose} aria-label="Back, close the file">‹ Back</Button>
        <Dialog.Title className="u2-pdfv__title" title={title}>{title}</Dialog.Title>
        <button type="button" className="u2-pdfv__icon" {...{ [SKIP_ATTRIBUTE]: "" }} aria-label="Take a screenshot and report an issue" title="Report an issue" onClick={() => void takeReport()}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
        </button>
        <Button size="sm" variant="primary" disabled={!bytes} disabledReason="Still downloading." aria-label={`Save ${name}`} onClick={() => bytes && void saveFile(bytes, name)}>Save</Button>
        {markCount > 0 && (
          <Button size="sm" variant="secondary" onDark disabled={!bytes || savingMarks} disabledReason={savingMarks ? "Adding your marks." : "Still downloading."} aria-label="Save a copy with my marks drawn in" onClick={() => void saveWithMarks()}>{savingMarks ? "Saving…" : "Save with marks"}</Button>
        )}
      </div>
      {saveNote && <p className="u2-pdfv__savenote" role="alert">{saveNote}</p>}
      <div className="u2-pdfv__tools" role="toolbar" aria-label="Viewer controls">
        <form
          className="u2-pdfv__goto"
          onSubmit={(e) => {
            e.preventDefault();
            goTo(Number(typed));
            setTyped("");
          }}
        >
          <input className="u2-pdfv__input" inputMode="numeric" enterKeyHint="go" aria-label="Go to page" placeholder={String(current)} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 4))} disabled={!doc} />
          <span className="u2-pdfv__of" aria-hidden="true">/ {total ?? "…"}</span>
          <button type="submit" className="u2-visually-hidden" disabled={!doc || !typed}>Go</button>
        </form>
        <span className="u2-visually-hidden" role="status">{pageLabel(current, total)}</span>
        <Button size="sm" variant="ghost" aria-label="Zoom out" disabled={!doc} onClick={() => setScale((s) => stepScale(s, -1))}>−</Button>
        <span className="u2-pdfv__zoom" aria-live="polite">{Math.round(clampScale(scale) * 100)}%</span>
        <Button size="sm" variant="ghost" aria-label="Zoom in" disabled={!doc} onClick={() => setScale((s) => stepScale(s, 1))}>+</Button>
        <Button size="sm" variant="ghost" disabled={!doc} onClick={fit}>Fit width</Button>
        <button type="button" className="u2-pdfv__tool" aria-pressed={annotOpen} aria-label="Annotate" title="Annotate: pen, highlighter, eraser" disabled={!doc} onClick={toggleAnnotate}>
          <Icon d={ICONS.pen} />
        </button>
      </div>
      {annotOpen && (
        <div className="u2-pdfv__annotbar" role="toolbar" aria-label="Annotate tools">
          {(["pan", "pen", "highlighter", "eraser"] as const).map((t) => (
            <button key={t} type="button" className="u2-pdfv__tool" aria-pressed={tool === t} aria-label={TOOL_LABEL[t]} title={TOOL_LABEL[t]} onClick={() => chooseTool(t)}>
              <Icon d={ICONS[t]} />
            </button>
          ))}
          <span className="u2-pdfv__sep" aria-hidden="true" />
          {COLOURS.map((c) => (
            <button key={c} type="button" className={`u2-pdfv__swatch u2-pdfv__swatch--${c}`} aria-pressed={colour === c} aria-label={`Colour ${c}`} title={`Colour ${c}`} onClick={() => setColour(c)} />
          ))}
          <span className="u2-pdfv__sep" aria-hidden="true" />
          {WIDTHS.map((w) => (
            <button key={w} type="button" className="u2-pdfv__tool" aria-pressed={width === w} aria-label={`Width ${w} of 3`} title={`Width ${w} of 3`} onClick={() => setWidth(w)}>
              <span className={`u2-pdfv__nib u2-pdfv__nib--${w}`} aria-hidden="true" />
            </button>
          ))}
          <span className="u2-pdfv__sep" aria-hidden="true" />
          <button type="button" className="u2-pdfv__tool" aria-label="Undo" title="Undo" disabled={undoCount === 0} onClick={doUndo}>
            <Icon d={ICONS.undo} />
          </button>
          <button type="button" className="u2-pdfv__tool" aria-label="Clear this page" title="Clear this page" disabled={!(marks[current]?.length)} onClick={doClearPage}>
            <Icon d={ICONS.clear} />
          </button>
        </div>
      )}
      {report && <ReportIssueDialog key={report.key} open onOpenChange={(o) => !o && setReport(null)} shot={report.shot} meta={report.meta} />}
      <div
        ref={scroller}
        className="u2-pdfv__scroll"
        tabIndex={0}
        role="region"
        aria-label="Document pages"
        data-tool={tool}
        onPointerDown={panDown}
        onPointerMove={panMove}
        onPointerUp={panEnd}
        onPointerCancel={panEnd}
      >
        {error ? (
          <div className="u2-pdfv__msg" role="alert">
            <p>{error}</p>
            <div className="u2-cluster">
              <Button variant="primary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
              <LinkButton variant="secondary" size="md" href={url} download={name}>Download instead</LinkButton>
            </div>
          </div>
        ) : !doc || !total ? (
          <div className="u2-pdfv__msg" role="status">
            <p>{bytes ? "Opening the file…" : `Downloading the file: ${downloadLabel(got.loaded, got.total)}`}</p>
            <progress className="u2-pdfv__progress" max={1} value={got.total ? Math.min(1, got.loaded / got.total) : undefined} aria-label="Download progress" />
            <p className="u2-muted">It opens here as soon as it has arrived.</p>
          </div>
        ) : (
          Array.from({ length: total }, (_, i) => i + 1).map((n) => <PageView key={`${n}`} doc={doc} number={n} scale={scale} active={active.has(n)} firstSize={firstSize} onSeen={seen} marks={{ strokes: marks, pen, onStroke: addMark, onErase: eraseMark, onGestureStart: gestureStart }} />)
        )}
      </div>
    </>
  );
}
