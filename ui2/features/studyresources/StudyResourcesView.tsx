"use client";

import { useMemo, useState } from "react";
import { useDcNotes } from "@/ui2/queries/dcnotes";
import { mergeResources } from "./resourceLogic";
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
  const items = useMemo(() => q.data?.notes ?? [], [q.data]);
  const chapters = useMemo(() => q.data?.chapters ?? [], [q.data]);
  const kinds = useMemo(() => [...new Set(items.map((n) => n.kind || "DC Notes"))].sort(), [items]);
  // TKT-0449: subject, then every chapter of its syllabus in order; a chapter with no notes reads "No lecture notes yet"
  const groups = useMemo(() => mergeResources(items, chapters, { find, kind }), [items, chapters, find, kind]);

  if (q.isPending) return <p className="u2-muted" role="status">Loading study resources…</p>;
  if (q.isError) return <p role="alert" className="u2-errorbox">Study resources could not be loaded. Try again in a moment.</p>;
  if (items.length === 0 && chapters.length === 0) return <p className="u2-muted">No study resources yet.</p>;
  return (
    <section className="u2-sres" aria-label="Study resources">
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
      {groups.map(([subject, rows]) => (
        // Subjects start folded so the page is a short list to choose from; a search, or a single match, opens them.
        <details key={`${subject}-${find ? "find" : "all"}`} className="u2-sres__group" open={find.trim() !== "" || groups.length === 1}>
          <summary><h2>{subject}</h2><span className="u2-muted">{rows.reduce((n, r) => n + r.notes.length, 0)}</span></summary>
          {rows.map(({ key, label, notes, missing }) => (
            <div key={key} className="u2-sres__chapter">
              <h3>{label}</h3>
              {missing && <p className="u2-muted u2-sres__missing">No lecture notes yet</p>}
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
        </details>
      ))}
    </section>
  );
}
