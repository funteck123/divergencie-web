"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { formatDate } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { Combobox } from "@/ui2/components/Combobox";
import { Skeleton } from "@/ui2/components/Skeleton";
import { useRecordings, useSetWatched, useWatched, type RecordingRecord } from "@/ui2/queries/recordings";
import { coursesInLevel, coursesOf, levelsOf, durationLabel, embedUrl, filterRecordings, groupByChapter, neighbours, reachedWatched, watchedCount, type ChapterGroup } from "./recordingsLogic";
import "@/ui2/features/accounts/accounts.css";
import "./recordings.css";

type Watched = Record<string, string>;
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";
const meta = (r: RecordingRecord) => [r.Date ? (formatDate(r.Date) as string) : "", durationLabel(r.DurationMin)].filter(Boolean).join(" · ");

/**
 * Class recordings, laid out the way Khan Academy lays out a course (TKT-0467): a course page (every chapter with one square per lesson), a chapter page
 * (its lessons) and a lesson page (the player, the chapter's lessons beside it, and Up next). The address holds where you are, so Back works.
 * The server already limits the list to this person's own subjects.
 */
export function RecordingLibrary() {
  const { data, isPending, error, refetch } = useRecordings();
  const watched: Watched = useWatched().data ?? {};
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [courseParam, setCourse] = useQueryState("course", parseAsString.withDefault("").withOptions({ history: "push" }));
  const [unitParam, setUnit] = useQueryState("unit", parseAsString.withDefault("").withOptions({ history: "push" }));
  const [picked, setPicked] = useQueryState("v", parseAsString.withDefault("").withOptions({ history: "push" }));
  const deferredQ = useDeferredValue(q);

  const all = useMemo(() => data ?? [], [data]);
  const courses = useMemo(() => coursesOf(all), [all]);
  const course = courses.find((c) => c.key === courseParam) ?? (picked ? courses.find((c) => filterRecordings(all, { q: "", course: c.key }).some((r) => r.RecordingID === picked)) : undefined) ?? courses[0];
  const levels = useMemo(() => levelsOf(courses), [courses]);
  const courseRows = useMemo(() => filterRecordings(all, { q: "", course: course?.key ?? "" }), [all, course?.key]);
  const groups = useMemo(() => groupByChapter(courseRows), [courseRows]);
  const lesson = courseRows.find((r) => r.RecordingID === picked);
  const unit = lesson ? groups.find((g) => g.rows.some((r) => r.RecordingID === lesson.RecordingID)) : groups.find((g) => g.key === unitParam);
  const found = useMemo(() => (deferredQ.trim() ? filterRecordings(all, { q: deferredQ, course: course?.key ?? "" }) : null), [all, deferredQ, course?.key]);

  const goCourse = () => { void setQ(null); void setPicked(null); void setUnit(null); };
  const goUnit = (g: ChapterGroup) => { void setQ(null); void setPicked(null); void setUnit(g.key); };
  const play = (r: RecordingRecord) => { void setQ(null); void setUnit(null); void setPicked(r.RecordingID); window.scrollTo({ top: 0 }); };

  if (error) {
    return (
      <div role="alert" className="u2-errorbox">
        Could not load the recordings: {error.message}{" "}
        <Button size="sm" variant="ghost" onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  if (isPending) return <Skeleton height={360} label="Loading recordings" />;
  if (all.length === 0 || !course) {
    return (
      <div className="u2-box u2-rec__empty">
        <strong className="u2-strong">No recordings yet</strong>
        <p className="u2-muted">Recordings of your classes appear here once they are checked and uploaded. Check again in a few days.</p>
      </div>
    );
  }

  const crumbs = (
    <nav className="u2-rec__crumbs" aria-label="Breadcrumb">
      <button type="button" className="u2-rec__crumb" onClick={goCourse}>{course.label}</button>
      {unit && lesson && <><span aria-hidden="true">›</span><button type="button" className="u2-rec__crumb" onClick={() => goUnit(unit)}>{unit.heading}</button></>}
    </nav>
  );

  return (
    <div className="u2-rec">
      <div className="u2-rec__top">
        {courses.length > 1 ? (
          <div className="u2-rec__pickers">
            {levels.length > 1 && (
              <div className="u2-rec__pick">
                <Combobox aria-label="Curriculum" value={course.level || "Other"} options={levels.map((l) => ({ value: l, label: l }))} onChange={(l) => { const first = coursesInLevel(courses, l)[0]; if (first) { goCourse(); void setCourse(first.key); } }} />
              </div>
            )}
            <div className="u2-rec__pick u2-rec__pick--subject">
              <Combobox aria-label="Subject" value={course.key} options={coursesInLevel(courses, course.level || "Other").map((c) => ({ value: c.key, label: c.short }))} onChange={(k) => { goCourse(); void setCourse(k); }} />
            </div>
          </div>
        ) : (
          <strong className="u2-strong">{course.label}</strong>
        )}
        <input type="search" className="u2-search" placeholder="Search this course…" aria-label="Search this course" value={q} onChange={(e) => void setQ(e.target.value || null, { history: "replace" })} />
      </div>

      {found ? (
        <section aria-label="Search results" className="u2-rec__panel">
          <p className="u2-muted" aria-live="polite">{found.length} of {courseRows.length} lessons</p>
          {found.length ? <LessonList rows={found} watched={watched} onPlay={play} /> : (
            <div className="u2-box u2-rec__empty"><strong className="u2-strong">No recordings match</strong><p className="u2-muted">Try a different word.</p><div><Button size="sm" variant="ghost" onClick={() => void setQ(null)}>Clear search</Button></div></div>
          )}
        </section>
      ) : lesson && unit ? (
        <Lesson key={lesson.RecordingID} lesson={lesson} unit={unit} groups={groups} watched={watched} crumbs={crumbs} onPlay={play} />
      ) : (
        <div className="u2-rec__course">
          <nav className="u2-rec__rail" aria-label="Chapters">
            <button type="button" className="u2-rec__railhead" aria-current={!unit ? "page" : undefined} onClick={goCourse}>
              <span className="u2-rec__railname">{course.label}</span>
              <span className="u2-rec__itemmeta">{groups.length} chapter{groups.length === 1 ? "" : "s"}</span>
            </button>
            {groups.map((g, i) => (
              <button key={g.key} type="button" className="u2-rec__railitem" aria-current={unit?.key === g.key ? "page" : undefined} onClick={() => goUnit(g)}>
                <span className="u2-rec__itemmeta">{g.chapterNo > 0 ? `CHAPTER ${g.chapterNo}` : `TOPIC ${i + 1}`}</span>
                <span className="u2-rec__chapter">{g.name}</span>
              </button>
            ))}
          </nav>
          <section className="u2-rec__panel">
            {unit ? (
              <>
                {crumbs}
                <h2 className="u2-rec__title">{unit.heading}</h2>
                <p className="u2-muted">{unit.rows.length} lesson{unit.rows.length === 1 ? "" : "s"} · {watchedCount(unit.rows, watched)} watched</p>
                <Squares group={unit} watched={watched} onPlay={play} />
                <Legend />
                <LessonList rows={unit.rows} watched={watched} onPlay={play} />
              </>
            ) : (
              <>
                <h2 className="u2-rec__title">{course.label}</h2>
                <p className="u2-muted" aria-live="polite">{courseRows.length} lesson{courseRows.length === 1 ? "" : "s"} · {watchedCount(courseRows, watched)} watched</p>
                <Legend />
                <ul className="u2-rec__units">
                  {groups.map((g) => (
                    <li key={g.key} className="u2-rec__unitrow">
                      <button type="button" className="u2-rec__crumb u2-rec__unitname" onClick={() => goUnit(g)}>{g.heading}</button>
                      <Squares group={g} watched={watched} onPlay={play} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <p className="u2-rec__legend">
      <span><i className="u2-rec__square" data-done="true" aria-hidden="true">✓</i> Watched</span>
      <span><i className="u2-rec__square" aria-hidden="true" /> Not watched</span>
    </p>
  );
}

function Squares({ group, watched, onPlay }: { group: ChapterGroup; watched: Watched; onPlay: (r: RecordingRecord) => void }) {
  return (
    <div className="u2-rec__squares">
      {group.rows.map((r) => (
        <button key={r.RecordingID} type="button" className="u2-rec__square" data-done={!!watched[r.RecordingID]} title={r.Title} aria-label={`${r.Title}${watched[r.RecordingID] ? ", watched" : ""}`} onClick={() => onPlay(r)}>
          {watched[r.RecordingID] ? "✓" : ""}
        </button>
      ))}
    </div>
  );
}

function LessonList({ rows, watched, current, onPlay }: { rows: readonly RecordingRecord[]; watched: Watched; current?: string; onPlay: (r: RecordingRecord) => void }) {
  return (
    <ul className="u2-rec__items">
      {rows.map((r) => (
        <li key={r.RecordingID}>
          <button type="button" className="u2-rec__item" aria-current={current === r.RecordingID ? "true" : undefined} onClick={() => onPlay(r)}>
            <span className="u2-rec__icon" data-done={!!watched[r.RecordingID]} aria-hidden="true">{watched[r.RecordingID] ? "✓" : "▶"}</span>
            <span className="u2-rec__itemtext">
              <span className="u2-rec__itemtitle">{r.Title}</span>
              <span className="u2-rec__itemmeta">{[meta(r), watched[r.RecordingID] ? "Watched" : ""].filter(Boolean).join(" · ")}</span>
            </span>
            {r.Hidden && <Badge kind="warning">Hidden from students</Badge>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Lesson({ lesson, unit, groups, watched, crumbs, onPlay }: { lesson: RecordingRecord; unit: ChapterGroup; groups: readonly ChapterGroup[]; watched: Watched; crumbs: React.ReactNode; onPlay: (r: RecordingRecord) => void }) {
  const save = useSetWatched();
  const [listOpen, setListOpen] = useState(true);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const done = !!watched[lesson.RecordingID];
  const near = neighbours(groups, lesson.RecordingID);

  // The player tells us its clock once we ask it to; at 80 per cent the lesson counts as watched.
  const mark = useRef<() => void>(() => {});
  useEffect(() => { mark.current = () => { if (!watched[lesson.RecordingID]) save.mutate({ id: lesson.RecordingID, watched: true }); }; });
  useEffect(() => {
    let sent = false;
    let length = lesson.DurationMin * 60; // the player sends its own length only now and then; keep the latest
    const heard = (e: MessageEvent) => {
      if (e.origin !== PLAYER_ORIGIN || e.source !== frame.current?.contentWindow) return;
      let msg: { event?: string; info?: { currentTime?: number; duration?: number } };
      try { msg = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (msg?.event !== "infoDelivery" && msg?.event !== "initialDelivery") return;
      if (typeof msg.info?.duration === "number" && msg.info.duration > 0) length = msg.info.duration;
      if (!sent && reachedWatched(msg.info?.currentTime, length)) { sent = true; mark.current(); }
    };
    const ask = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: lesson.YouTubeId, channel: "widget" }), PLAYER_ORIGIN);
    window.addEventListener("message", heard);
    const timer = window.setInterval(ask, 2000);
    return () => { window.removeEventListener("message", heard); window.clearInterval(timer); };
  }, [lesson.YouTubeId, lesson.DurationMin]);

  return (
    <div className="u2-rec__lesson">
      {crumbs}
      <div className="u2-rec__layout" data-list={listOpen}>
        <aside className="u2-rec__side" aria-label="Lessons in this chapter">
          <button type="button" className="u2-rec__crumb u2-rec__toggle" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>{listOpen ? "‹ Hide lessons" : "› Show lessons"}</button>
          {listOpen && <LessonList rows={unit.rows} watched={watched} current={lesson.RecordingID} onPlay={onPlay} />}
        </aside>
        <section className="u2-rec__player" aria-label="Video player">
          <h2 className="u2-rec__title">{lesson.Title}</h2>
          <div className="u2-rec__frame">
            <iframe ref={frame} src={embedUrl(lesson.YouTubeId)} title={lesson.Title} allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <div className="u2-rec__nav">
            <Button variant={done ? "ghost" : "secondary"} aria-pressed={done} onClick={() => save.mutate({ id: lesson.RecordingID, watched: !done })}>{done ? "Watched ✓" : "Mark as watched"}</Button>
          </div>
          <h3 className="u2-rec__about">About</h3>
          <span className="u2-rec__sub">{[unit.heading, near.index >= 0 ? `Lesson ${near.index + 1} of ${near.total}` : ""].filter(Boolean).join(" · ")}</span>
          <div className="u2-rec__chips">
            {lesson.Date && <Badge kind="neutral">{formatDate(lesson.Date) as string}</Badge>}
            {lesson.DurationMin > 0 && <Badge kind="neutral">{durationLabel(lesson.DurationMin)}</Badge>}
            {lesson.Batch && <Badge kind="info">{lesson.Batch}</Badge>}
            {lesson.Hidden && <Badge kind="warning">Hidden from students</Badge>}
          </div>
        </section>
      </div>
      <div className="u2-rec__upnext">
        <Button variant="ghost" disabled={!near.prev} disabledReason="This is the first lesson." onClick={() => near.prev && onPlay(near.prev)}>Previous lesson</Button>
        <span className="u2-rec__nexttitle">{near.next ? `Up next: ${near.next.Title}` : "That was the last lesson."}</span>
        <Button variant="primary" disabled={!near.next} disabledReason="This is the last lesson." onClick={() => near.next && onPlay(near.next)}>Next lesson</Button>
      </div>
    </div>
  );
}
