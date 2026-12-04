"use client";

import { useMemo, useState } from "react";
import { useDcNotes } from "@/ui2/queries/dcnotes";
import "./solver.css";

/**
 * TKT-0449: DC Notes. The notes DivergenCIE shares, grouped by subject. A note opens in the DC Whiteboard as a board of its pages, as the person's own copy
 * to write on. Nothing shows until there is at least one note, and a fault in loading the list never breaks the solver.
 */
export function DcNotes() {
  const q = useDcNotes();
  const [find, setFind] = useState("");
  // subject, then chapter in syllabus order; a note with no chapter goes under "Other notes"
  const groups = useMemo(() => {
    const n = find.trim().toLowerCase();
    const bySubject = new Map<string, Map<string, { no: number; notes: NonNullable<typeof q.data> }>>();
    for (const note of q.data ?? []) {
      if (n && !`${note.title} ${note.subject} ${note.chapter ?? ""}`.toLowerCase().includes(n)) continue;
      const subject = note.subject || "Other";
      const chapter = note.chapter || "Other notes";
      const chapters = bySubject.get(subject) ?? new Map();
      const entry = chapters.get(chapter) ?? { no: note.chapterNo ?? 999, notes: [] };
      entry.notes.push(note);
      chapters.set(chapter, entry);
      bySubject.set(subject, chapters);
    }
    return [...bySubject.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([subject, chapters]) => [subject, [...chapters.entries()].sort(([, a], [, b]) => a.no - b.no)] as const);
  }, [q.data, find]);
  if (q.isError || !q.data || q.data.length === 0) return null;
  return (
    <section className="u2-dcnotes" aria-label="DC Notes">
      <h2>DC Notes</h2>
      <p className="u2-muted">Notes from DivergenCIE. Each opens in the DC Whiteboard as your own copy, so you can write on it.</p>
      {q.data.length > 6 && <input type="search" className="u2-search" placeholder="Find a note…" aria-label="Find a note" value={find} onChange={(e) => setFind(e.target.value)} />}
      {groups.length === 0 && <p className="u2-muted">No note matches.</p>}
      {groups.map(([subject, chapters]) => (
        <div key={subject} className="u2-dcnotes__group">
          <h3>{subject}</h3>
          {chapters.map(([chapter, { notes }]) => (
            <div key={chapter} className="u2-dcnotes__chapter">
              <h4>{chapter}</h4>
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
