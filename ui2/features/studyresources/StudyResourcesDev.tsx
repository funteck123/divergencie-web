"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { enrolledServices } from "@/ui2/features/portal/portalLogic";
import { apiFetch } from "@/ui2/queries/client";
import { useMe } from "@/ui2/queries/me";
import { yearlyPdfUrl } from "@/ui2/queries/solver";
import { Combobox } from "@/ui2/components/Combobox";
import { useDcNotes } from "@/ui2/queries/dcnotes";
import { mergeResources, type ChapterRow } from "./resourceLogic";
import { extraPapers, levelOf, libraryKey, searchRows, subjectList, type Design, type SubjectInfo } from "./studyDevLogic";
import "./studyDev.css";

const DESIGNS: { id: Design; label: string }[] = [{ id: "a", label: "A: side list" }, { id: "b", label: "B: compact rows" }, { id: "c", label: "C: subject tiles" }];
const KEY = "dc_sres_subject";
const LEVELS = ["IGCSE", "A Level", "Other"] as const;

function NoteLinks({ row }: { row: ChapterRow }) {
  return (
    <ul className="u2-sdev__notes">
      {row.notes.map((n) => (
        <li key={n.id}>
          <a className="u2-sdev__note" href={`/whiteboard.html?note=${encodeURIComponent(n.id)}`}>
            <span>{n.title}</span>
            <span className="u2-sdev__pages">{n.pages} p</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** One chapter: a line that opens to its notes. A chapter with nothing is a quiet line that cannot open. */
function Chapter({ row, open }: { row: ChapterRow; open?: boolean }) {
  if (row.notes.length === 0) {
    return <div className="u2-sdev__chapter u2-sdev__chapter--none"><span>{row.label}</span><span className="u2-sdev__count">none yet</span></div>;
  }
  return (
    <details className="u2-sdev__chapter" open={open}>
      <summary><span>{row.label}</span><span className="u2-sdev__count">{row.notes.length}</span></summary>
      <NoteLinks row={row} />
    </details>
  );
}

/**
 * The rebuilt DC Study Resources, on trial beside the current page (owner, 14 Dec 2026). One subject at a time instead of every subject stacked, three layouts over
 * the same data. Notes open in the DC Whiteboard as before.
 */
export function StudyResourcesDev({ design, onDesign, userId }: { design: Design; onDesign: (d: Design) => void; userId: string }) {
  const q = useDcNotes();
  const me = useMe(userId);
  const yearly = useQuery({ queryKey: ["sdev-yearly"] as const, queryFn: () => apiFetch<Parameters<typeof extraPapers>[0]>("/api/mcq/yearly-library"), staleTime: 10 * 60_000, retry: false });
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState(() => (typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) || ""));
  const [kind, setKind] = useState("");
  const items = useMemo(() => q.data?.notes ?? [], [q.data]);
  const chapters = useMemo(() => q.data?.chapters ?? [], [q.data]);
  const kinds = useMemo(() => [...new Set(items.map((n) => n.kind || "DC Notes"))].sort(), [items]);
  const groups = useMemo(() => mergeResources(items, chapters), [items, chapters]);
  const ofKind = useMemo(() => (kind ? mergeResources(items, chapters, { kind }) : groups), [groups, items, chapters, kind]);
  const subjects = useMemo(() => subjectList(ofKind), [ofKind]);
  const hits = useMemo(() => searchRows(find.trim() ? mergeResources(items, chapters, { find, kind }) : []), [items, chapters, find, kind]);

  if (q.isPending) return <p className="u2-muted" role="status">Loading study resources…</p>;
  if (q.isError) return <p role="alert" className="u2-errorbox">Study resources could not be loaded. Try again in a moment.</p>;
  if (subjects.length === 0 && !kind) return <p className="u2-muted">No study resources yet.</p>;

  const pick = (s: string) => { setPicked(s); window.localStorage.setItem(KEY, s); };
  // Layout C starts on the tiles; A and B always show a subject.
  const current: SubjectInfo | undefined = subjects.find((s) => s.name === picked) ?? (design === "c" ? undefined : [...subjects].sort((a, b) => b.notes - a.notes)[0]); // the fullest subject, never an empty one
  const rows = current ? (ofKind.find(([s]) => s === current.name)?.[1] ?? []) : [];
  const byLevel = LEVELS.map((level) => [level, subjects.filter((s) => levelOf(s.name) === level).sort((a, b) => Number(b.notes > 0) - Number(a.notes > 0))] as const) // subjects with notes first, each part still A to Z.filter(([, list]) => list.length);
  // TKT-0569 / TKT-0570: the subject's Google Classroom, ZNotes and sample responses, also still in their old places
  const key = current ? libraryKey(current.name) : null;
  const classrooms = enrolledServices(me.data?.enrollments, me.data?.services).filter((s) => !!s.GCRLink && !!key && !!current?.name.includes(String(s.SubjectCode || "-")));
  const extras = current ? extraPapers(yearly.data, current.name) : [];
  const also = (classrooms.length > 0 || extras.length > 0) && (
    <div className="u2-checks u2-sdev__also">
      {classrooms.map((s) => <a key={s._key} className="u2-pill" href={String(s.GCRLink)} target="_blank" rel="noreferrer">Google Classroom{s._myBatch ? ` · ${s._myBatch}` : ""}</a>)}
      {extras.map((e) => <a key={e.paperId} className="u2-pill" href={yearlyPdfUrl(e.paperId)} target="_blank" rel="noreferrer">{e.title}</a>)}
    </div>
  );
  const chapterList = <div className={design === "c" ? "u2-sdev__list u2-sdev__list--two" : "u2-sdev__list"}>{rows.map((r) => <Chapter key={r.key} row={r} open={design === "a" && r.notes.length > 0 && r.notes.length <= 6} />)}</div>;

  return (
    <section className="u2-sdev" aria-label="Study resources">
      <div className="u2-toolbar">
        <input type="search" className="u2-search" placeholder="Search all subjects…" aria-label="Search all subjects" value={find} onChange={(e) => setFind(e.target.value)} />
        {design === "b" && (
          <div className="u2-sdev__pick"><Combobox aria-label="Subject" value={current?.name ?? ""} onChange={pick} options={subjects.map((s) => ({ value: s.name, label: s.name }))} /></div>
        )}
        {kinds.length > 1 && (
          <div className="u2-sdev__pick"><Combobox aria-label="Type of resource" value={kind} onChange={setKind} placeholder="All types" options={kinds.map((k) => ({ value: k, label: k }))} /></div>
        )}
        <div className="u2-seg u2-toolbar__new" role="group" aria-label="Layout on trial">
          {DESIGNS.map((d) => (
            <button key={d.id} type="button" className="u2-seg__btn" aria-pressed={design === d.id} data-on={design === d.id} onClick={() => onDesign(d.id)}>{d.label}</button>
          ))}
        </div>
      </div>

      {find.trim() ? (
        hits.length === 0 ? <p className="u2-muted">Nothing matches.</p> : (
          <div className="u2-sdev__list">
            {hits.map((h) => (
              <details key={h.key} className="u2-sdev__chapter" open={hits.length <= 8}>
                <summary><span><span className="u2-muted">{h.subject} · </span>{h.row.label}</span><span className="u2-sdev__count">{h.row.notes.length}</span></summary>
                <NoteLinks row={h.row} />
              </details>
            ))}
          </div>
        )
      ) : design === "a" ? (
        <div className="u2-sdev__split">
          <nav className="u2-sdev__rail" aria-label="Subjects">
            {byLevel.map(([level, list]) => (
              <div key={level}>
                <h2>{level}</h2>
                {list.map((s) => (
                  <button key={s.name} type="button" className="u2-sdev__subject" data-empty={s.notes === 0} aria-current={current?.name === s.name} onClick={() => pick(s.name)}>
                    <span>{s.short}</span><span className="u2-sdev__count">{s.notes}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div>
            <h2 className="u2-sdev__title">{current?.name}</h2>
            {also}
            {chapterList}
          </div>
        </div>
      ) : design === "b" ? (
        <>
          {current && <p className="u2-muted u2-sdev__summary">{current.notes} notes · {current.withNotes} of {current.chapters} chapters</p>}
          {also}
          {chapterList}
        </>
      ) : current ? (
        <>
          <div className="u2-sdev__head">
            <button type="button" className="u2-seg__btn" onClick={() => pick("")}>← Subjects</button>
            <h2 className="u2-sdev__title">{current.name}</h2>
          </div>
          {also}
          {chapterList}
        </>
      ) : (
        byLevel.map(([level, list]) => (
          <div key={level}>
            <h2 className="u2-sdev__title">{level}</h2>
            <div className="u2-sdev__tiles">
              {list.map((s) => (
                <button key={s.name} type="button" className="u2-sdev__tile" data-empty={s.notes === 0} onClick={() => pick(s.name)}>
                  <strong>{s.short}</strong>
                  <span className="u2-muted">{s.notes} notes · {s.withNotes} of {s.chapters} chapters</span>
                </button>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
