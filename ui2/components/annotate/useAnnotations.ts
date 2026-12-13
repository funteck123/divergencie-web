"use client";
// The state of one annotated document: the tool and ink the person chose, the marks, the undo steps, loading and saving, and Ctrl+Z.
// A view calls this once and hands the result to <Toolbar> and <AnnotCanvas>. Nothing here knows about PDFs, pictures or answers.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { annReduce, emptyState } from "./history";
import { DEFAULT_COLOUR, DEFAULT_TEXT_SIZE, DEFAULT_TOOL, DEFAULT_WIDTH, countMarks, type Colour, type Mark, type NewMark, type Pt, type Tool, type Width } from "./model";
import { LocalAnnotStore, type AnnotStore, type LegacySource } from "./store";

export interface UseAnnotationsOptions {
  /** One key per document (and per person, and per question in Test mode). */
  docKey: string;
  /** Where the marks are kept. Defaults to this device. */
  store?: AnnotStore;
  /** Old marks to read once when the new key has none. */
  legacy?: readonly LegacySource[];
  /** The tool a person starts on (a viewer that scrolls passes "pan"). */
  initialTool?: Tool;
  /** Text size in css px. Pass the live --u2-text-md value (tokenPx), or leave the default of 14. */
  textSize?: number;
  /** Ctrl/Cmd+Z undoes while true (default). A page with several annotated pictures turns it on only for the one being drawn on. */
  undoKey?: boolean;
}

const SAVE_DELAY_MS = 250;
const NONE: readonly Mark[] = [];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable);

export function useAnnotations(opts: UseAnnotationsOptions) {
  const { docKey, initialTool = DEFAULT_TOOL, textSize = DEFAULT_TEXT_SIZE, undoKey = true } = opts;
  const [tool, setTool] = useState<Tool>(initialTool);
  const [colour, setColour] = useState<Colour>(DEFAULT_COLOUR);
  const [width, setWidth] = useState<Width>(DEFAULT_WIDTH);
  const [state, dispatch] = useReducer(annReduce, undefined, () => emptyState());
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const ready = loadedKey === docKey; // marks of another document are still shown until the new ones arrive, but are never saved under the new key
  const [store] = useState<AnnotStore>(() => opts.store ?? new LocalAnnotStore());
  const legacy = useRef(opts.legacy);
  useEffect(() => { legacy.current = opts.legacy; });

  // load when the document changes
  useEffect(() => {
    let alive = true;
    void store.load(docKey, legacy.current).then((doc) => {
      if (!alive) return;
      dispatch({ type: "load", doc });
      setLoadedKey(docKey);
    });
    return () => { alive = false; };
  }, [docKey, store]);

  // save a moment after the last change, and at once when the view goes away; never before the saved marks have loaded
  const latest = useRef({ doc: state.doc, docKey, ready });
  useEffect(() => { latest.current = { doc: state.doc, docKey, ready }; });
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => { void store.save(docKey, state.doc); }, SAVE_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [state.doc, docKey, ready, store]);
  useEffect(() => {
    const flush = () => { const l = latest.current; if (l.ready) void store.save(l.docKey, l.doc); };
    // a closed tab, a reload or a page left for another app must not lose the last stroke that is still waiting for its timer
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); flush(); };
  }, [store]);

  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  useEffect(() => {
    if (!undoKey) return;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typing(e.target)) { e.preventDefault(); undo(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, undoKey]);

  return {
    ready, tool, setTool, colour, setColour, width, setWidth, textSize,
    doc: state.doc,
    marksOf: (scope: string): readonly Mark[] => state.doc[scope] ?? NONE,
    total: countMarks(state.doc),
    canUndo: state.past.length > 0,
    undo,
    /** The handlers an <AnnotCanvas> of this scope takes. */
    handlersFor: (scope: string) => ({
      onBegin: () => dispatch({ type: "begin" }),
      onAdd: (mark: NewMark) => dispatch({ type: "add", scope, mark }),
      onUpdate: (mark: Mark) => dispatch({ type: "update", scope, mark }),
      onRemove: (id: number) => dispatch({ type: "remove", scope, id }),
      onErase: (at: Pt, w: number, h: number) => dispatch({ type: "erase", scope, at, w, h }),
    }),
    clear: (scope: string) => dispatch({ type: "clear", scope }),
    /** The surface changed height: keep every mark of the scope on the same spot of the paper. */
    rescale: (scope: string, factor: number) => dispatch({ type: "scaleY", scope, factor }),
  };
}
