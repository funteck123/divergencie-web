"use client";

import { useToolsSlot } from "@/ui2/components/ToolsSlot";
import { useMemo } from "react";
import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { formatDate } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { Skeleton } from "@/ui2/components/Skeleton";
import { useDcNotes, type DcNote } from "@/ui2/queries/dcnotes";
import { ExpandList } from "@/ui2/features/services/ExpandList";
import { chapterNoteRows, noteTotals, subjectNoteRows, type ChapterNoteRow, type NoteTotals, type SubjectNoteRow } from "./notesAdminLogic";
import "@/ui2/features/accounts/accounts.css";
import "@/ui2/features/recordings/recordings.css";

const VIEWS = ["chapters", "subjects", "all"] as const;
const STATS: { id: keyof NoteTotals; label: string }[] = [
  { id: "notes", label: "Notes" }, { id: "chapters", label: "Chapters in the syllabus" }, { id: "withNotes", label: "Chapters with notes" }, { id: "withoutNotes", label: "Chapters without notes" },
  { id: "subjectsWithNotes", label: "Subjects with notes" }, { id: "pages", label: "Pages of notes" },
];
const uploaded = (n: DcNote) => (n.updated > 0 ? (formatDate(new Date(n.updated).toISOString().slice(0, 10)) as string) : "—");

/** Management: how many lecture notes we have parsed, which chapters of every subject we offer have none, and the full list. Same shape as the Recordings dashboard. */
export function LectureNotesAdmin() {
  const tools = useToolsSlot();
  const q = useDcNotes();
  const [view, setView] = useQueryState("view", parseAsStringLiteral(VIEWS).withDefault("chapters"));
  const [find, setFind] = useQueryState("q", parseAsString.withDefault(""));
  const [gaps, setGaps] = useQueryState("gaps", parseAsBoolean.withDefault(false));
  const notes = useMemo(() => q.data?.notes ?? [], [q.data]);
  const syllabus = useMemo(() => q.data?.chapters ?? [], [q.data]);
  const totals = useMemo(() => noteTotals(notes, syllabus), [notes, syllabus]);
  const allChapters = useMemo(() => chapterNoteRows(notes, syllabus), [notes, syllabus]);
  const needle = find.trim().toLowerCase();
  const matches = (parts: string[]) => !needle || parts.join(" ").toLowerCase().includes(needle);
  const chapters = useMemo(() => allChapters.filter((c) => (!gaps || (c.inSyllabus && c.notes === 0)) && matches([c.curriculum, c.course, c.chapter, ...c.titles])), [allChapters, gaps, needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = useMemo(() => subjectNoteRows(allChapters).filter((s) => (!gaps || s.withNotes < s.chapters) && matches([s.curriculum, s.course])), [allChapters, gaps, needle]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const subjectColumns: Column<SubjectNoteRow>[] = [
    { id: "curriculum", header: "Curriculum", width: 110, sortValue: (r) => r.curriculum, cell: (r) => r.curriculum },
    { id: "course", header: "Course", sortValue: (r) => r.course, tip: (r) => r.course, cell: (r) => r.course },
    { id: "coverage", header: "Chapters with notes", width: 220, filterable: false, sortValue: (r) => (r.chapters ? r.withNotes / r.chapters : 0), cell: (r) => r.text },
    { id: "notes", header: "Notes", width: 80, numeric: true, filterable: false, sortValue: (r) => r.notes, cell: (r) => r.notes },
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
          <button type="button" className="u2-seg__btn" aria-pressed={view === "chapters"} data-on={view === "chapters"} onClick={() => void setView("chapters")}>By chapter</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "subjects"} data-on={view === "subjects"} onClick={() => void setView("subjects")}>By subject</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "all"} data-on={view === "all"} onClick={() => void setView("all")}>All notes</button>
        </div>
        <input type="search" className="u2-search" placeholder="Search course, chapter or title…" aria-label="Search lecture notes" value={find} onChange={(e) => void setFind(e.target.value || null)} />
        {view !== "all" && <Button size="sm" variant="ghost" aria-pressed={gaps} onClick={() => void setGaps(gaps ? null : true)}>Only chapters without notes</Button>}
        {tools.slotEl}
      </div>
      {view === "chapters" ? (
        <DataTable toolsInto={tools.slot} caption="Lecture notes by chapter" rows={chapters} columns={chapterColumns} rowKey={(r) => r.key} loading={q.isPending} initialSort={{ id: "course", dir: "asc" }} emptyText={needle || gaps ? "No matches." : "No syllabus chapters."} />
      ) : view === "subjects" ? (
        <DataTable toolsInto={tools.slot} caption="Lecture notes by subject" rows={subjects} columns={subjectColumns} rowKey={(r) => r.key} loading={q.isPending} initialSort={{ id: "course", dir: "asc" }} emptyText={needle || gaps ? "No matches." : "No subjects."} />
      ) : (
        <DataTable toolsInto={tools.slot} caption="All lecture notes" rows={list} columns={noteColumns} rowKey={(n) => n.id} loading={q.isPending} initialSort={{ id: "updated", dir: "desc" }} emptyText={needle ? "No matches." : "No lecture notes yet."} />
      )}
    </section>
  );
}
