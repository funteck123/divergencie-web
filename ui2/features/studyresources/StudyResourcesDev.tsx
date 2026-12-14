"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, Presentation } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { enrolledServices } from "@/ui2/features/portal/portalLogic";
import { apiFetch } from "@/ui2/queries/client";
import { useMe } from "@/ui2/queries/me";
import { yearlyPdfUrl } from "@/ui2/queries/solver";
import { Combobox } from "@/ui2/components/Combobox";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { useDcNotes, type DcNote } from "@/ui2/queries/dcnotes";
import { mergeResources, type ChapterRow } from "./resourceLogic";
import { extraPapers, levelOf, libraryKey, searchRows, subjectList } from "./studyDevLogic";
import { downloadNote } from "./noteDownload";
import { componentOf } from "./noteComponents";
import "./studyDev.css";

const KEY = "dc_sres_subject";
const LEVELS = ["IGCSE", "A Level", "Other"] as const;

// TKT-0589 (owner): the notes are a table in the same style as the Accounts table. A note opens nothing by itself; two small joined buttons open it in the whiteboard or download it (TKT-0584).
const dateText = (ms: number) => (ms ? new Date(ms).toLocaleDateString("en-GB") : "—");
interface NoteRow extends DcNote { chapterLabel: string }
/** The notes of one chapter, or (byChapter) all chapters in one table with a Chapter column, grouped by chapter to begin with (TKT-0595, TKT-0597). */
function NoteTable({ rows, caption, byChapter = false }: { rows: readonly ChapterRow[]; caption: string; byChapter?: boolean }) {
  const notes: NoteRow[] = rows.flatMap((r) => r.notes.map((n) => ({ ...n, chapterLabel: r.label })));
  const [busy, setBusy] = useState("");
  const download = async (id: string, title: string) => {
    setBusy(id);
    try { await downloadNote(id, title); }
    catch (e) { toast.error(`Could not download: ${e instanceof Error ? e.message : "try again"}`); }
    finally { setBusy(""); }
  };
  const order = (n: NoteRow) => String(rows.findIndex((r) => r.label === n.chapterLabel) + 100).padStart(4, "0"); // chapters stay in syllabus order
  const columns: Column<NoteRow>[] = [
    ...(byChapter ? [{ id: "chapter", header: "Chapter", width: 220, sortValue: order, filterValue: order, valueLabel: (v: string) => rows[Number(v) - 100]?.label ?? v, tip: (n: NoteRow) => n.chapterLabel, cell: (n: NoteRow) => n.chapterLabel }] : []),
    { id: "component", header: "Component", width: 110, sortValue: (n) => componentOf(n), cell: (n) => componentOf(n) },
    { id: "title", header: "Note", sortValue: (n) => n.title, tip: (n) => n.title, lines: 2, cell: (n) => n.title },
    { id: "kind", header: "Type", width: 90, sortValue: (n) => n.kind || "DC Notes", cell: (n) => n.kind || "DC Notes" },
    { id: "updated", header: "Updated", width: 90, sortValue: (n) => n.updated, filterable: false, cell: (n) => dateText(n.updated) },
    {
      id: "open", header: "", width: 76, filterable: false,
      cell: (n) => (
        <span className="u2-sdev__acts">
          <a href={`/whiteboard.html?note=${encodeURIComponent(n.id)}&fresh=1`} target="_blank" rel="noopener noreferrer" title="Open a new board in DC Whiteboard (new tab)" aria-label={`Open ${n.title} in DC Whiteboard`}><Presentation size={16} aria-hidden="true" /></a>
          <button type="button" title="Download PDF" aria-label={`Download ${n.title}`} disabled={busy === n.id} onClick={() => download(n.id, n.title)}><Download size={16} aria-hidden="true" /></button>
        </span>
      ),
    },
  ];
  return <DataTable caption={caption} rows={notes} columns={columns} rowKey={(n) => `${n.chapterLabel}|${n.id}`} initialSort={{ id: "title", dir: "asc" }} initialGroup={byChapter ? "chapter" : undefined} />;
}

/** TKT-0598: the notes that are not lecture notes (ZNotes, revision guides, example candidate responses, other) and the ZNotes PDFs, in one table with their type. */
interface MixedRow { key: string; title: string; type: string; component: string; updated: number; note?: DcNote; href?: string }
function NotesTable({ notes, links, caption }: { notes: readonly DcNote[]; links: readonly OverallLink[]; caption: string }) {
  const [busy, setBusy] = useState("");
  const download = async (id: string, title: string) => {
    setBusy(id);
    try { await downloadNote(id, title); }
    catch (e) { toast.error(`Could not download: ${e instanceof Error ? e.message : "try again"}`); }
    finally { setBusy(""); }
  };
  const rows: MixedRow[] = [
    ...notes.map((n) => ({ key: n.id, title: n.title, type: n.kind || "Other", component: componentOf(n), updated: n.updated, note: n })),
    ...links.map((l) => ({ key: l.key, title: l.title, type: "ZNotes", component: l.component ?? "—", updated: 0, href: l.href })),
  ];
  const columns: Column<MixedRow>[] = [
    { id: "component", header: "Component", width: 110, sortValue: (r) => r.component, cell: (r) => r.component },
    { id: "title", header: "Note", sortValue: (r) => r.title, tip: (r) => r.title, lines: 2, cell: (r) => r.title },
    { id: "type", header: "Type", width: 120, sortValue: (r) => r.type, cell: (r) => r.type },
    { id: "updated", header: "Updated", width: 90, sortValue: (r) => r.updated, filterable: false, cell: (r) => dateText(r.updated) },
    {
      id: "open", header: "", width: 76, filterable: false,
      cell: (r) => r.note ? (
        <span className="u2-sdev__acts">
          <a href={`/whiteboard.html?note=${encodeURIComponent(r.note.id)}&fresh=1`} target="_blank" rel="noopener noreferrer" title="Open a new board in DC Whiteboard (new tab)" aria-label={`Open ${r.title} in DC Whiteboard`}><Presentation size={16} aria-hidden="true" /></a>
          <button type="button" title="Download PDF" aria-label={`Download ${r.title}`} disabled={busy === r.key} onClick={() => download(r.key, r.title)}><Download size={16} aria-hidden="true" /></button>
        </span>
      ) : <a className="u2-sdev__go" href={r.href} target="_blank" rel="noreferrer" aria-label={`Open ${r.title}`} title="Open"><ExternalLink size={16} aria-hidden="true" /></a>,
    },
  ];
  return <DataTable caption={caption} rows={rows} columns={columns} rowKey={(r) => r.key} initialSort={{ id: "type", dir: "asc" }} />;
}

interface OverallLink { key: string; title: string; href: string; component?: string }
function LinkTable({ label, links }: { label: string; links: readonly OverallLink[] }) {
  // TKT-0592: where the links belong to a component (Theory, ATP ...), that is the first column and the name loses the part it repeats
  const hasComponent = links.some((l) => l.component);
  const columns: Column<OverallLink>[] = [
    ...(hasComponent ? [{ id: "component", header: "Component", width: 110, sortValue: (l: OverallLink) => l.component ?? "", cell: (l: OverallLink) => l.component ?? "—" }] : []),
    { id: "title", header: "Name", sortValue: (l) => l.title, tip: (l) => l.title, lines: 2, cell: (l) => l.title },
    { id: "open", header: "", width: 60, filterable: false, cell: (l) => <a className="u2-sdev__go" href={l.href} target="_blank" rel="noreferrer" aria-label={`Open ${l.title}`} title="Open"><ExternalLink size={16} aria-hidden="true" /></a> },
  ];
  return <DataTable caption={`Links: ${label}`} rows={links} columns={columns} rowKey={(l) => l.key} initialSort={{ id: "title", dir: "asc" }} />;
}

// TKT-0594: a long name is trimmed to one line; while the pointer is on it, the line scrolls along to show the rest.
const slideIn = (e: { currentTarget: HTMLElement }) => {
  const l = e.currentTarget.querySelector<HTMLElement>(".u2-sdev__label");
  if (l && l.scrollWidth > l.clientWidth) { l.style.textOverflow = "clip"; l.scrollTo({ left: l.scrollWidth, behavior: "smooth" }); }
};
const slideBack = (e: { currentTarget: HTMLElement }) => {
  const l = e.currentTarget.querySelector<HTMLElement>(".u2-sdev__label");
  if (l) { l.scrollTo({ left: 0, behavior: "smooth" }); l.style.textOverflow = ""; }
};

/**
 * The rebuilt DC Study Resources, on trial beside the current page (owner, 14 Dec 2026; TKT-0580, TKT-0581: one side bar with a back button, one layout).
 * The side bar lists the subjects; picking one shows its parts there instead (what covers the whole subject, then each chapter). Notes open in the DC Whiteboard.
 */
export function StudyResourcesDev({ userId }: { userId: string }) {
  const q = useDcNotes();
  const me = useMe(userId);
  const yearly = useQuery({ queryKey: ["sdev-yearly"] as const, queryFn: () => apiFetch<Parameters<typeof extraPapers>[0]>("/api/mcq/yearly-library"), staleTime: 10 * 60_000, retry: false });
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState(() => (typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) || ""));
  const [kind, setKind] = useState("");
  const [part, setPart] = useState("");
  const items = useMemo(() => q.data?.notes ?? [], [q.data]);
  const chapters = useMemo(() => q.data?.chapters ?? [], [q.data]);
  const kinds = useMemo(() => [...new Set(items.map((n) => n.kind || "DC Notes"))].sort(), [items]);
  const groups = useMemo(() => mergeResources(items, chapters, { kind }), [items, chapters, kind]);
  const subjects = useMemo(() => subjectList(groups), [groups]);
  const hits = useMemo(() => searchRows(find.trim() ? mergeResources(items, chapters, { find, kind }) : []), [items, chapters, find, kind]);

  if (q.isPending) return <p className="u2-muted" role="status">Loading study resources…</p>;
  if (q.isError) return <p role="alert" className="u2-errorbox">Study resources could not be loaded. Try again in a moment.</p>;
  if (subjects.length === 0 && !kind) return <p className="u2-muted">No study resources yet.</p>;

  const pick = (s: string) => { setPicked(s); setPart(""); window.localStorage.setItem(KEY, s); };
  const current = subjects.find((s) => s.name === picked);
  const wanted = find.trim().toLowerCase();
  const fits = (text: string) => !wanted || text.toLowerCase().includes(wanted);

  // TKT-0569 / TKT-0570: the subject's Google Classroom, ZNotes and sample responses, also still in their old places
  const key = current ? libraryKey(current.name) : null;
  const classrooms = enrolledServices(me.data?.enrollments, me.data?.services).filter((s) => !!s.GCRLink && !!key && !!current?.name.includes(String(s.SubjectCode || "-")));
  const extras = current ? extraPapers(yearly.data, current.name) : [];
  const overall = [
    { id: "all:classroom", label: "Google Classroom", links: classrooms.map((s) => ({ key: s._key, title: `Google Classroom${s._myBatch ? ` · ${s._myBatch}` : ""}`, href: String(s.GCRLink) })) },
    { id: "all:samples", label: "Sample responses", links: extras.filter((e) => e.group === "Sample responses").map((e) => ({ key: e.paperId, title: e.title, href: yearlyPdfUrl(e.paperId), component: e.component })) },
  ].filter((o) => o.links.length > 0);
  const allRows = current ? (groups.find(([s]) => s === current.name)?.[1] ?? []) : [];
  // TKT-0598: chapters hold the lecture notes only; every other kind of note goes to the Overall "Notes" entry (an emptied "Other" chapter is dropped)
  const isLecture = (n: DcNote) => (n.kind || "DC Notes") === "DC Notes";
  const extraNotes = allRows.flatMap((r) => r.notes.filter((n) => !isLecture(n)));
  const rows = allRows.map((r) => ({ ...r, notes: r.notes.filter(isLecture), missing: r.notes.filter(isLecture).length === 0 })).filter((r) => !(r.key.endsWith("|Other") && r.notes.length === 0));
  const zLinks = extras.filter((e) => e.group === "ZNotes").map((e) => ({ key: e.paperId, title: e.title, href: yearlyPdfUrl(e.paperId), component: e.component }));
  const NOTES = "all:notes";
  const shownExtra = extraNotes.filter((n) => fits("Notes") || fits(n.title));
  const shownZ = zLinks.filter((l) => fits("Notes") || fits(l.title));
  const notesCount = shownExtra.length + shownZ.length;
  const shownOverall = overall.filter((o) => fits(o.label) || o.links.some((l) => fits(l.title)));
  const shownChapters = rows.filter((r) => fits(r.label) || r.notes.some((n) => fits(n.title)));
  const ALL = "all:chapters";
  const withNotes = shownChapters.filter((r) => r.notes.length > 0);
  const openId = [ALL, NOTES, ...shownChapters.map((r) => r.key), ...shownOverall.map((o) => o.id)].includes(part) ? part : (withNotes.length > 0 ? ALL : (notesCount > 0 ? NOTES : (shownOverall[0]?.id ?? "")));
  const openChapter = shownChapters.find((r) => r.key === openId);
  const openOverall = shownOverall.find((o) => o.id === openId);

  const entry = (id: string, label: string, count: number, on: boolean, go: () => void) => (
    <button key={id} type="button" className="u2-sdev__subject" data-empty={count === 0} aria-current={on} title={label} onClick={go} onMouseEnter={slideIn} onMouseLeave={slideBack} onFocus={slideIn} onBlur={slideBack}>
      <span className="u2-sdev__label">{label}</span><span className="u2-sdev__count">{count}</span>
    </button>
  );
  const byLevel = LEVELS.map((level) => [level, subjects.filter((s) => levelOf(s.name) === level && (fits(s.name) || hits.some((h) => h.subject === s.name))).sort((a, b) => Number(b.notes > 0) - Number(a.notes > 0))] as const).filter(([, list]) => list.length);

  return (
    <section className="u2-sdev" aria-label="Study resources">
      {/* TKT-0601: back, search and type in one row above everything. The back arrow keeps its place when hidden, so the boxes never move (TKT-0582). */}
      <div className="u2-sdev__find">
        <button type="button" className="u2-seg__btn u2-sdev__back" data-off={!current} disabled={!current} aria-label="All subjects" title="All subjects" onClick={() => { pick(""); setFind(""); }}>←</button>
        <input type="search" className="u2-search" placeholder="Search…" aria-label={current ? "Search this subject" : "Search all subjects"} value={find} onChange={(e) => setFind(e.target.value)} />
        {kinds.length > 1 && <Combobox aria-label="Type of resource" value={kind} onChange={setKind} placeholder="All types" options={kinds.map((k) => ({ value: k, label: k }))} />}
      </div>
      <div className="u2-sdev__split">
        <div className="u2-sdev__side">
          <nav className="u2-sdev__rail" aria-label={current ? "Parts of the subject" : "Subjects"}>
            {current ? (
              <>
                {(shownOverall.length > 0 || notesCount > 0) && <div><h2>Overall</h2>{shownOverall.filter((o) => o.id === "all:classroom").map((o) => entry(o.id, o.label, o.links.length, openId === o.id, () => setPart(o.id)))}{notesCount > 0 && entry(NOTES, "Notes", notesCount, openId === NOTES, () => setPart(NOTES))}{shownOverall.filter((o) => o.id !== "all:classroom").map((o) => entry(o.id, o.label, o.links.length, openId === o.id, () => setPart(o.id)))}</div>}
                {shownChapters.length > 0 && <div><h2>Chapters</h2>{withNotes.length > 0 && entry(ALL, "All chapters", withNotes.reduce((n, r) => n + r.notes.length, 0), openId === ALL, () => setPart(ALL))}{shownChapters.map((r) => entry(r.key, r.label, r.notes.length, openId === r.key, () => setPart(r.key)))}</div>}
              </>
            ) : (
              byLevel.map(([level, list]) => <div key={level}><h2>{level}</h2>{list.map((s) => entry(s.name, s.short, s.notes, false, () => pick(s.name)))}</div>)
            )}
          </nav>
        </div>
        <div className="u2-sdev__main">
          {current && (
            <>
              <h2 className="u2-sdev__title">{current.name}</h2>
              <h3 className="u2-sdev__part">{openId === ALL ? "All chapters" : openId === NOTES ? "Notes" : (openChapter?.label ?? openOverall?.label ?? "Nothing matches")}</h3>
              {openId === NOTES && <NotesTable notes={shownExtra} links={shownZ} caption={`Notes (other kinds): ${current.name}`} />}
              {openId === ALL && <NoteTable rows={withNotes} caption={`Notes: ${current.name}`} byChapter />}
              {openChapter && (openChapter.notes.length ? <NoteTable rows={[openChapter]} caption={`Notes: ${openChapter.label}`} /> : <p className="u2-muted">No lecture notes yet</p>)}
              {openOverall && <LinkTable label={openOverall.label} links={openOverall.links} />}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
