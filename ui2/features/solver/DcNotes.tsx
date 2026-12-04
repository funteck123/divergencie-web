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
  const groups = useMemo(() => {
    const n = find.trim().toLowerCase();
    const out = new Map<string, NonNullable<typeof q.data>>();
    for (const note of q.data ?? []) {
      if (n && !`${note.title} ${note.subject}`.toLowerCase().includes(n)) continue;
      const key = note.subject || "Other";
      out.set(key, [...(out.get(key) ?? []), note]);
    }
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [q.data, find]);
  if (q.isError || !q.data || q.data.length === 0) return null;
  return (
    <section className="u2-dcnotes" aria-label="DC Notes">
      <h2>DC Notes</h2>
      <p className="u2-muted">Notes from DivergenCIE. Each opens in the DC Whiteboard as your own copy, so you can write on it.</p>
      {q.data.length > 6 && <input type="search" className="u2-search" placeholder="Find a note…" aria-label="Find a note" value={find} onChange={(e) => setFind(e.target.value)} />}
      {groups.length === 0 && <p className="u2-muted">No note matches.</p>}
      {groups.map(([subject, notes]) => (
        <div key={subject} className="u2-dcnotes__group">
          <h3>{subject}</h3>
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
    </section>
  );
}
