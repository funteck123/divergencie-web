"use client";

import { useToolsSlot } from "@/ui2/components/ToolsSlot";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseAsStringLiteral, useQueryState, parseAsString } from "nuqs";
import { formatDate } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { Skeleton } from "@/ui2/components/Skeleton";
import { apiFetch } from "@/ui2/queries/client";
import { useRecordings } from "@/ui2/queries/recordings";
import { byChapter, joinRecordings, type SyllabusChapter, totalsOf, type AdminRow, type ChapterRow, type DatasetRow, type Totals } from "./adminLogic";
import "@/ui2/features/accounts/accounts.css";
import "./recordings.css";

const VIEWS = ["chapters", "all"] as const;
const STATS: { id: keyof Totals; label: string }[] = [
  { id: "recordings", label: "Recordings" }, { id: "unique", label: "Without duplicates" }, { id: "mapped", label: "Mapped to a chapter" }, { id: "processed", label: "Processed" },
  { id: "onYouTube", label: "On YouTube" }, { id: "inPortal", label: "In portal" }, { id: "visible", label: "Visible to students" }, { id: "hidden", label: "Hidden" },
];
const yes = (v: boolean) => (v ? "Yes" : "No");

/** Management: how far every class recording has got (recorded, processed, on YouTube, in the portal), by course and chapter, and the full list. */
export function RecordingsAdmin() {
  const tools = useToolsSlot();
  const dataset = useQuery({ queryKey: ["recording-dataset"] as const, queryFn: () => apiFetch<{ updated: string | null; rows: DatasetRow[] }>("/api/recordings/dataset") });
  const library = useRecordings();
  const syllabus = useQuery({ queryKey: ["recording-syllabus-chapters"] as const, staleTime: 3_600_000, queryFn: async () => (await apiFetch<{ chapters: SyllabusChapter[] }>("/api/recordings/syllabus-chapters")).chapters });
  const [view, setView] = useQueryState("view", parseAsStringLiteral(VIEWS).withDefault("chapters"));
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const rows = useMemo(() => joinRecordings(dataset.data?.rows ?? [], library.data ?? []), [dataset.data, library.data]);
  const totals = useMemo(() => totalsOf(rows), [rows]);
  const needle = q.trim().toLowerCase();
  const matches = (parts: string[]) => !needle || parts.join(" ").toLowerCase().includes(needle);
  const chapters = byChapter(rows, syllabus.data ?? []).filter((c) => matches([c.curriculum, c.course, c.chapter]));
  const list = rows.filter((r) => matches([r.title, r.curriculum, r.subject, r.code, r.chapter, r.batch, r.instructor, r.portal]));

  const error = dataset.error ?? library.error;
  if (error) return <div role="alert" className="u2-errorbox">Could not load the recordings: {error.message} <Button size="sm" variant="ghost" onClick={() => { void dataset.refetch(); void library.refetch(); }}>Try again</Button></div>;

  const chapterColumns: Column<ChapterRow>[] = [
    { id: "curriculum", header: "Curriculum", width: 100, sortValue: (r) => r.curriculum, cell: (r) => r.curriculum },
    { id: "course", header: "Course", width: 240, sortValue: (r) => r.course, tip: (r) => r.course, cell: (r) => r.course },
    { id: "chapterNo", header: "No.", width: 56, numeric: true, filterable: false, sortValue: (r) => Number(r.chapterNo || 999), cell: (r) => r.chapterNo || "—" },
    { id: "chapter", header: "Chapter", tip: (r) => r.chapter, sortValue: (r) => r.chapter, cell: (r) => r.chapter },
    { id: "recordings", header: "Recordings", width: 100, numeric: true, filterable: false, sortValue: (r) => r.recordings, cell: (r) => r.recordings },
    { id: "processed", header: "Processed", width: 90, numeric: true, filterable: false, sortValue: (r) => r.processed, cell: (r) => r.processed },
    { id: "onYouTube", header: "On YouTube", width: 100, numeric: true, filterable: false, sortValue: (r) => r.onYouTube, cell: (r) => r.onYouTube },
    { id: "visible", header: "Visible", width: 80, numeric: true, filterable: false, sortValue: (r) => r.visible, cell: (r) => r.visible },
  ];
  const columns: Column<AdminRow>[] = [
    { id: "title", header: "Recording", filterable: false, tip: (r) => r.title, sortValue: (r) => r.title, cell: (r) => (r.youtubeId ? <a href={`https://youtu.be/${r.youtubeId}`} target="_blank" rel="noreferrer">{r.title}</a> : r.title) },
    { id: "curriculum", header: "Curriculum", width: 96, sortValue: (r) => r.curriculum, cell: (r) => r.curriculum || "—" },
    { id: "subject", header: "Subject", width: 150, tip: (r) => r.subject, sortValue: (r) => r.subject, cell: (r) => [r.subject, r.code].filter(Boolean).join(" ") || "—" },
    { id: "chapter", header: "Chapter", width: 190, tip: (r) => r.chapter, sortValue: (r) => r.chapter, cell: (r) => r.chapter || "—" },
    { id: "date", header: "Date", width: 96, sortValue: (r) => r.date, cell: (r) => (r.date ? (formatDate(r.date) as string) : "—") },
    { id: "processed", header: "Processed", width: 88, sortValue: (r) => yes(r.processed), cell: (r) => yes(r.processed) },
    { id: "youtube", header: "YouTube", width: 80, sortValue: (r) => yes(!!r.youtubeId), cell: (r) => yes(!!r.youtubeId) },
    { id: "portal", header: "Portal", width: 120, sortValue: (r) => r.portal, cell: (r) => <Badge kind={r.portal === "Visible" ? "success" : r.portal === "Hidden" ? "warning" : "neutral"}>{r.portal}</Badge> },
    { id: "source", header: "Source", width: 150, sortValue: (r) => r.source, cell: (r) => r.source },
  ];

  const loading = dataset.isPending || library.isPending;
  return (
    <section className="u2-accounts">
      <div className="u2-toolbar">
        <h1>Recordings</h1>
        {dataset.data?.updated && <span className="u2-muted u2-toolbar__new">Updated {formatDate(dataset.data.updated.slice(0, 10)) as string}</span>}
      </div>
      {loading ? <Skeleton height={80} label="Loading recording totals" /> : (
        <dl className="u2-rec__stats">
          {STATS.map((s) => <div key={s.id} className="u2-rec__stat"><dt>{s.label}</dt><dd>{totals[s.id]}</dd></div>)}
        </dl>
      )}
      <div className="u2-toolbar">
        <div className="u2-seg" role="group" aria-label="View">
          <button type="button" className="u2-seg__btn" aria-pressed={view === "chapters"} data-on={view === "chapters"} onClick={() => void setView("chapters")}>By chapter</button>
          <button type="button" className="u2-seg__btn" aria-pressed={view === "all"} data-on={view === "all"} onClick={() => void setView("all")}>All recordings</button>
        </div>
        <input type="search" className="u2-search" placeholder="Search course, chapter or title…" aria-label="Search recordings" value={q} onChange={(e) => void setQ(e.target.value || null)} />
        {tools.slotEl}
      </div>
      {view === "chapters" ? (
        <DataTable toolsInto={tools.slot} caption="Recordings by chapter" rows={chapters} columns={chapterColumns} rowKey={(r) => r.key} loading={loading} initialSort={{ id: "course", dir: "asc" }} emptyText={needle ? "No matches." : "No recordings."} />
      ) : (
        <DataTable toolsInto={tools.slot} caption="All recordings" rows={list} columns={columns} rowKey={(r) => r.key} loading={loading} initialSort={{ id: "date", dir: "desc" }} emptyText={needle ? "No matches." : "No recordings."} />
      )}
    </section>
  );
}
