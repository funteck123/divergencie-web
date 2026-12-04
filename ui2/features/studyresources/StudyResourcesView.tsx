"use client";

import { useMemo, useState } from "react";
import { useDcNotes } from "@/ui2/queries/dcnotes";
import "./studyresources.css";

/**
 * TKT-0509: DC Study Resources. Material DivergenCIE serves for study, not question papers: DC Notes now, then ZNotes, revision guides, worksheets, example candidate
 * responses. Same shape as the Question Solver (subject, then chapter). Each item opens in the DC Whiteboard as the person's own copy, so they can write on it.
 * The type chips show only when there is more than one type. A fault in loading the list shows a plain message, never a crash.
 */
export function StudyResourcesView() {
  const q = useDcNotes();
  const [find, setFind] = useState("");
  const [kind, setKind] = useState("");
  const items = q.data ?? [];
  const kinds = useMemo(() => [...new Set(items.map((n) => n.kind || "DC Notes"))].sort(), [items]);
  // subject, then chapter in syllabus order; an item with no chapter goes under "Other"
  const groups = useMemo(() => {
    const n = find.trim().toLowerCase();
    const bySubject = new Map<string, Map<string, { no: number; notes: typeof items }>>();
    for (const note of items) {
      if (kind && (note.kind || "DC Notes") !== kind) continue;
      if (n && !`${note.title} ${note.subject} ${note.chapter ?? ""}`.toLowerCase().includes(n)) continue;
      const subject = note.subject || "Other";
      const chapter = note.chapter || "Other";
      const chapters = bySubject.get(subject) ?? new Map();
      const entry = chapters.get(chapter) ?? { no: note.chapterNo ?? 999, notes: [] };
      entry.notes.push(note);
      chapters.set(chapter, entry);
      bySubject.set(subject, chapters);
    }
    return [...bySubject.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([subject, chapters]) => [subject, [...chapters.entries()].sort(([, a], [, b]) => a.no - b.no)] as const);
  }, [items, find, kind]);

  if (q.isPending) return <p className="u2-muted" role="status">Loading study resources…</p>;
  if (q.isError) return <p role="alert" className="u2-errorbox">Study resources could not be loaded. Try again in a moment.</p>;
  if (items.length === 0) return <p className="u2-muted">No study resources yet.</p>;
  return (
    <section className="u2-sres" aria-label="Study resources">
      <p className="u2-muted">Notes and guides from DivergenCIE, by subject and chapter. Each one opens in the DC Whiteboard as your own copy, so you can write on it.</p>
      <div className="u2-toolbar">
        <input type="search" className="u2-search" placeholder="Find a resource…" aria-label="Find a resource" value={find} onChange={(e) => setFind(e.target.value)} />
        {kinds.length > 1 && (
          <div className="u2-seg" role="group" aria-label="Type of resource">
            {["", ...kinds].map((k) => (
              <button key={k || "all"} type="button" className="u2-seg__btn" aria-pressed={kind === k} data-on={kind === k} onClick={() => setKind(k)}>{k || "All"}</button>
            ))}
          </div>
        )}
      </div>
      {groups.length === 0 && <p className="u2-muted">Nothing matches.</p>}
      {groups.map(([subject, chapters]) => (
        <div key={subject} className="u2-sres__group">
          <h2>{subject}</h2>
          {chapters.map(([chapter, { notes }]) => (
            <div key={chapter} className="u2-sres__chapter">
              <h3>{chapter}</h3>
              <ul>
                {notes.map((n) => (
                  <li key={n.id}>
                    <a className="u2-pill" href={`/whiteboard.html?note=${encodeURIComponent(n.id)}`}>{n.title}</a>
                    <span className="u2-muted">{n.pages} page{n.pages === 1 ? "" : "s"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
