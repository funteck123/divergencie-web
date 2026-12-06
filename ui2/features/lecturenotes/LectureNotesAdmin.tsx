"use client";

import { useToolsSlot } from "@/ui2/components/ToolsSlot";
import { useMemo, useState } from "react";
import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { formatDate } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { Skeleton } from "@/ui2/components/Skeleton";
import { readGroupDefault, writeGroupDefault } from "@/ui2/components/tableTools";
import { useDcNotes, type DcNote } from "@/ui2/queries/dcnotes";
import { useServices } from "@/ui2/queries/services";
import { ExpandList } from "@/ui2/features/services/ExpandList";
import { chapterNoteRows, gapSubjects, isLectureNote, noteTotals, serviceOnlySubjects, subjectNoteRows, type ChapterNoteRow, type NoteTotals } from "./notesAdminLogic";
import "@/ui2/features/accounts/accounts.css";
import "@/ui2/features/recordings/recordings.css";
import "./lecturenotes.css";

const VIEWS = ["gaps", "subjects", "chapters", "all"] as const;
const CHAPTERS_CAPTION = "Lecture notes by chapter";
const STATS: { id: keyof NoteTotals; label: string }[] = [
  { id: "notes", label: "Notes" }, { id: "chapters", label: "Chapters in the syllabus" }, { id: "withNotes", label: "Chapters with notes" }, { id: "withoutNotes", label: "Chapters without notes" },
  { id: "subjectsWithNotes", label: "Subjects with notes" },
];
const uploaded = (n: DcNote) => (n.updated > 0 ? (formatDate(new Date(n.updated).toISOString().slice(0, 10)) as string) : "—");

/** Management: how many lecture notes we have parsed, which chapters of every subject we offer have none, and the full list. Same shape as the Recordings dashboard. */
export function LectureNotesAdmin() {
  const tools = useToolsSlot();
  const q = useDcNotes();
  const [view, setView] = useQueryState("view", parseAsStringLiteral(VIEWS).withDefault("gaps"));
  const services = useServices();
  const [openSubjects, setOpenSubjects] = useState<ReadonlySet<string>>(new Set());
  // The by-chapter table opens grouped by curriculum and course (every group closed), so the list is short and every subject shows; a saved choice of the person wins.
  useState(() => { try { if (typeof window !== "undefined" && !readGroupDefault(window.localStorage, CHAPTERS_CAPTION)) writeGroupDefault(window.localStorage, CHAPTERS_CAPTION, "curriculum,course"); } catch { /* storage off: the table opens flat */ } });
  const [find, setFind] = useQueryState("q", parseAsString.withDefault(""));
  const [gaps, setGaps] = useQueryState("gaps", parseAsBoolean.withDefault(false));
  const notes = useMemo(() => (q.data?.notes ?? []).filter(isLectureNote), [q.data]); // lecture notes only: whiteboard exports, never ZNotes or other study resources
  const syllabus = useMemo(() => q.data?.chapters ?? [], [q.data]);
  const extra = useMemo(() => serviceOnlySubjects(services.data ?? [], syllabus), [services.data, syllabus]);
  const totals = useMemo(() => noteTotals(notes, syllabus, extra), [notes, syllabus, extra]);
  const allChapters = useMemo(() => chapterNoteRows(notes, syllabus), [notes, syllabus]);
  const needle = find.trim().toLowerCase();
  const matches = (parts: string[]) => !needle || parts.join(" ").toLowerCase().includes(needle);
  const chapters = useMemo(() => allChapters.filter((c) => (!gaps || (c.inSyllabus && c.notes === 0)) && matches([c.curriculum, c.course, c.chapter, ...c.titles])), [allChapters, gaps, needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = useMemo(() => subjectNoteRows(allChapters, extra).filter((s) => (!gaps || s.chapters === 0 || s.withNotes < s.chapters) && matches([s.curriculum, s.course, ...s.rows.flatMap((r) => [r.chapter, ...r.titles])])), [allChapters, extra, gaps, needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const gapList = useMemo(() => gapSubjects(subjectNoteRows(allChapters, extra)).filter((g) => matches([g.row.curriculum, g.row.course, ...g.missing.map((r) => r.chapter)])), [allChapters, extra, needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => notes.filter((n) => matches([n.title, n.subject, n.chapter ?? "", n.kind ?? ""])), [notes, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.error) return <div role="alert" className="u2-errorbox">Could not load the lecture notes: {q.error.message} <Button size="sm" variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>;

  const chapterColumns: Column<ChapterNoteRow>[] = [
    { id: "curriculum", header: "Curriculum", width: 100, sortValue: (r) => r.curriculum, cell: (r) => r.curriculum },
    { id: "course", header: "Course", width: 220, sortValue: (r) => r.course, tip: (r) => r.course, cell: (r) => r.course },
    { id: "no", header: "No.", width: 56, numeric: true, filterable: false, sortValue: (r) => (r.inSyllabus ? r.order : 9999), cell: (r) => r.no || "—" },
    { id: "chapter", header: "Chapter", width: 260, tip: (r) => r.chapter, sortValue: (r) => r.chapter, cell: (r) => r.chapter },
    { id: "notes", header: "Notes", width: 70, numeric: true, filterable: false, sortValue: (r) => r.notes, cell: (r) => r.notes },
    { id: "titles", header: "Note titles", filterable: false, cell: (r) => <ExpandList items={r.titles} label="notes" /> },
    { id: "status", header: "Status", width: 120, filterValue: (r) => (r.notes > 0 ? "Has notes" : r.inSyllabus ? "No notes yet" : "Not in syllabus"), sortValue: (r) => r.notes, cell: (r) => (r.notes > 0 ? <Badge kind="success">Has notes</Badge> : r.inSyllabus ? <Badge kind="warning">No notes yet</Badge> : <Badge kind="neutral">Not in syllabus</Badge>) },
  ];
  const noteColumns: Column<DcNote>[] = [
    { id: "title", header: "Note", filterable: false, tip: (n) => n.title, sortValue: (n) => n.title, cell: (n) => <a href={`/whiteboard.html?note=${encodeURIComponent(n.id)}`}>{n.title}</a> },
    { id: "subject", header: "Subject", width: 190, tip: (n) => n.subject, sortValue: (n) => n.subject, cell: (n) => n.subject || "—" },
    { id: "chapter", header: "Chapter", width: 220, tip: (n) => n.chapter ?? "", sortValue: (n) => n.chapter ?? "", cell: (n) => n.chapter || "—" },
    { id: "kind", header: "Kind", width: 110, sortValue: (n) => n.kind || "DC Notes", cell: (n) => n.kind || "DC Notes" },
    { id: "pages", header: "Pages", width: 70, numeric: true, filterable: false, sortValue: (n) => n.pages, cell: (n) => n.pages },
    { id: "updated", header: "Uploaded", width: 110, filterable: false, sortValue: (n) => n.updated, cell: (n) => uploaded(n) },
  ];

  return (
    <section className="u2-accounts">
      <div className="u2-toolbar">
        <h1>Lecture notes</h1>
      </div>
      {q.isPending ? <Skeleton height={80} label="Loading lecture note totals" /> : (
        <dl className="u2-rec__stats">
          {STATS.map((s) => <div key={s.id} className="u2-rec__stat"><dt>{s.label}</dt><dd>{s.id === "subjectsWithNotes" ? `${totals.subjectsWithNotes} of ${totals.subjects}` : totals[s.id]}</dd></div>)}
        </dl>
      )}
      <div className="u2-toolbar">
        <div className="u2-seg" role="group" aria-label="View">
          <button type="button" className="u2-seg__btn" aria-pressed={view === "gaps"} data-on={view === "gaps"} onClick={() => void setView("gaps")}>Gaps</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "chapters"} data-on={view === "chapters"} onClick={() => void setView("chapters")}>By chapter</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "subjects"} data-on={view === "subjects"} onClick={() => void setView("subjects")}>By subject</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "all"} data-on={view === "all"} onClick={() => void setView("all")}>All notes</button>
        </div>
        <input type="search" className="u2-search" placeholder="Search course, chapter or title…" aria-label="Search lecture notes" value={find} onChange={(e) => void setFind(e.target.value || null)} />
        {view !== "all" && view !== "gaps" && <Button size="sm" variant="ghost" aria-pressed={gaps} onClick={() => void setGaps(gaps ? null : true)}>Only chapters without notes</Button>}
        {tools.slotEl}
      </div>
      {view === "chapters" && !q.isPending && <p className="u2-ln__count" role="status">Showing {chapters.length} chapter{chapters.length === 1 ? "" : "s"} in {new Set(chapters.map((c) => `${c.curriculum}|${c.course}`)).size} subjects. Open a subject group to see its chapters.</p>}
      {view === "all" && !q.isPending && <p className="u2-ln__count" role="status">Showing {list.length} note{list.length === 1 ? "" : "s"}</p>}
      {view === "chapters" ? (
        <DataTable toolsInto={tools.slot} caption={CHAPTERS_CAPTION} rows={chapters} columns={chapterColumns} rowKey={(r) => r.key} loading={q.isPending} initialSort={{ id: "course", dir: "asc" }} emptyText={needle || gaps ? "No matches." : "No syllabus chapters."} />
      ) : view === "gaps" ? (
        q.isPending ? <Skeleton height={200} label="Loading gaps" /> : (
          <>
            <p className="u2-ln__count" role="status">Showing {gapList.length} subject{gapList.length === 1 ? "" : "s"} that have notes, {gapList.reduce((n, g) => n + g.missing.length, 0)} chapter{gapList.reduce((n, g) => n + g.missing.length, 0) === 1 ? "" : "s"} without notes</p>
            {gapList.length === 0 ? <p className="u2-muted">{needle ? "No matches." : "No subject has a lecture note yet."}</p> : gapList.map(({ row, missing }) => (
              <section key={row.key} className="u2-ln__group u2-ln__gap" aria-label={`${row.curriculum} ${row.course}`}>
                <h2 className="u2-ln__heading">{row.curriculum} {row.course} <span className="u2-muted">{row.text}</span></h2>
                {missing.length === 0 ? <p className="u2-muted u2-ln__none">Every chapter has notes.</p> : (
                  <ol className="u2-ln__missing">
                    {missing.map((r) => <li key={r.key}><span className="u2-ln__no">{r.no}</span> {r.chapter}</li>)}
                  </ol>
                )}
              </section>
            ))}
          </>
        )
      ) : view === "subjects" ? (
        q.isPending ? <Skeleton height={200} label="Loading subjects" /> : (
          <>
            <p className="u2-ln__count" role="status">Showing {subjects.length} subject{subjects.length === 1 ? "" : "s"}{needle || gaps ? " that match" : ""}</p>
            {subjects.length === 0 ? <p className="u2-muted">No matches.</p> : [...new Set(subjects.map((s) => s.curriculum))].map((cur) => (
              <section key={cur} className="u2-ln__group" aria-label={cur}>
                <h2 className="u2-ln__heading">{cur} <span className="u2-muted">({subjects.filter((s) => s.curriculum === cur).length})</span></h2>
                <ul className="u2-ln__list">
                  {subjects.filter((s) => s.curriculum === cur).map((s) => {
                    const open = openSubjects.has(s.key);
                    const shown = s.rows.filter((r) => !gaps || (r.inSyllabus && r.notes === 0));
                    return (
                      <li key={s.key} className="u2-ln__subject">
                        <button type="button" className="u2-ln__head" aria-expanded={open} onClick={() => setOpenSubjects((p) => { const n = new Set(p); if (n.has(s.key)) n.delete(s.key); else n.add(s.key); return n; })}>
                          <span className="u2-topic__arrow" aria-hidden="true">▶</span>
                          <strong className="u2-strong">{s.course}</strong>
                          <span className="u2-ln__text">{s.text}</span>
                          {s.status === "Has notes" ? <Badge kind="success">Has notes</Badge> : <Badge kind="warning">No notes yet</Badge>}
                        </button>
                        {open && (s.rows.length === 0 ? <p className="u2-muted u2-ln__none">No syllabus chapters are listed for this subject.</p> : (
                          <table className="u2-ln__chapters">
                            <caption className="u2-visually-hidden">{s.course} chapters</caption>
                            <thead><tr><th>No.</th><th>Chapter</th><th>Notes</th><th>Note titles</th></tr></thead>
                            <tbody>
                              {shown.map((r) => (
                                <tr key={r.key}>
                                  <td>{r.no || "—"}</td>
                                  <td>{r.chapter}</td>
                                  <td>{r.notes}</td>
                                  <td>{r.notes > 0 ? r.titles.join(", ") : <span className="u2-muted">No notes yet</span>}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ))}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )
      ) : (
        <DataTable toolsInto={tools.slot} caption="All lecture notes" rows={list} columns={noteColumns} rowKey={(n) => n.id} loading={q.isPending} initialSort={{ id: "updated", dir: "desc" }} emptyText={needle ? "No matches." : "No lecture notes yet."} />
      )}
    </section>
  );
}
