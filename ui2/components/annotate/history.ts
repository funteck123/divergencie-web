// The marks of a document plus the undo steps, moved only by these actions (a reducer, so it is tested without a browser).
import { MAX_UNDO, nextId, type AnnotDoc, type Mark, type NewMark, type Pt } from "./model";
import { eraseAt } from "./geometry";

export interface AnnState { doc: AnnotDoc; past: AnnotDoc[] }
export const emptyState = (doc: AnnotDoc = {}): AnnState => ({ doc, past: [] });

export type AnnAction =
  /** A gesture that edits or erases starts: remember the state to come back to. Call it once per gesture (one undo step per gesture). */
  | { type: "begin" }
  /** A new mark. Remembers the state itself. */
  | { type: "add"; scope: string; mark: NewMark }
  /** Replace the mark with the same id (a text box moved, resized or retyped). No undo step; send "begin" first. */
  | { type: "update"; scope: string; mark: Mark }
  /** Erase at a point of the scope. No undo step; send "begin" first. */
  | { type: "erase"; scope: string; at: Pt; w: number; h: number }
  | { type: "remove"; scope: string; id: number }
  | { type: "clear"; scope: string }
  /** The surface got taller or shorter: every mark of the scope keeps its place on the paper (y and height are multiplied by factor). No undo step. */
  | { type: "scaleY"; scope: string; factor: number }
  | { type: "undo" }
  /** The saved marks arrived: they become the document and the undo steps start again. */
  | { type: "load"; doc: AnnotDoc };

/** Remember the state before a change (the newest last), keep the last `max`. */
export const remember = (past: readonly AnnotDoc[], before: AnnotDoc, max = MAX_UNDO): AnnotDoc[] => [...past, before].slice(-max);

export function undoStep(past: readonly AnnotDoc[]): { past: AnnotDoc[]; restored: AnnotDoc } | null {
  if (!past.length) return null;
  return { past: past.slice(0, -1), restored: past[past.length - 1]! };
}

/** The doc with the scope's list replaced; an empty list removes the scope. */
export function withScope(doc: AnnotDoc, scope: string, list: readonly Mark[]): AnnotDoc {
  const next = { ...doc };
  if (list.length) next[scope] = [...list];
  else delete next[scope];
  return next;
}

export function annReduce(st: AnnState, a: AnnAction): AnnState {
  switch (a.type) {
    case "begin": return { ...st, past: remember(st.past, st.doc) };
    case "add": {
      const mark = { ...a.mark, id: nextId(st.doc) } as Mark;
      return { doc: withScope(st.doc, a.scope, [...(st.doc[a.scope] ?? []), mark]), past: remember(st.past, st.doc) };
    }
    case "update": {
      const list = st.doc[a.scope] ?? [];
      if (!list.some((m) => m.id === a.mark.id)) return st;
      return { ...st, doc: withScope(st.doc, a.scope, list.map((m) => (m.id === a.mark.id ? a.mark : m))) };
    }
    case "erase": {
      const list = st.doc[a.scope];
      if (!list?.length) return st;
      const kept = eraseAt(list, a.at, a.w, a.h);
      return kept === list ? st : { ...st, doc: withScope(st.doc, a.scope, kept) };
    }
    case "remove": {
      const list = st.doc[a.scope] ?? [];
      if (!list.some((m) => m.id === a.id)) return st;
      return { doc: withScope(st.doc, a.scope, list.filter((m) => m.id !== a.id)), past: remember(st.past, st.doc) };
    }
    case "clear": return st.doc[a.scope]?.length ? { doc: withScope(st.doc, a.scope, []), past: remember(st.past, st.doc) } : st;
    case "scaleY": {
      const list = st.doc[a.scope];
      if (!list?.length || !(a.factor > 0)) return st;
      return { ...st, doc: withScope(st.doc, a.scope, list.map((m) => (m.kind === "text" ? { ...m, y: m.y * a.factor, h: m.h * a.factor } : { ...m, pts: m.pts.map((q) => ({ x: q.x, y: q.y * a.factor })) }))) };
    }
    case "undo": { const u = undoStep(st.past); return u ? { doc: u.restored, past: u.past } : st; }
    case "load": return emptyState(a.doc);
  }
}

