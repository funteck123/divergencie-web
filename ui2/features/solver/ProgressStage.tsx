"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { Skeleton } from "@/ui2/components/Skeleton";
import { Sheet } from "@/ui2/components/Sheet";
import { Combobox } from "@/ui2/components/Combobox";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { Field } from "@/ui2/components/Field";
import { ApiError } from "@/ui2/queries/client";
import { SELF_PREFIX } from "./teacherCheckLogic";
import { getQuestionImage, getQuestionResponses, handwritingUrl, loadProgress } from "@/ui2/queries/solver";
import { LineChart, type Series } from "./Charts";
import { buildBarModel } from "./mistakeBars";
import { Feedback } from "./Feedback";
import { SOLID_AT, splitMistakeChart, completionFor, togo, type Completion } from "./progressLogic";
import { attemptMatches, chapterLabel, historyRows, naturalQuestionSort, pctOf, seriesByAccount, type HistoryRow } from "./solverLogic";
import type { AttemptRow, Leaderboard, Library, RankEntry, YearlyLibrary } from "./solverTypes";
import "./solver.css";

type Tab = "progress" | "completion" | "history" | "mistakes" | "leaderboard";
const TABS: { id: Tab; label: string }[] = [{ id: "progress", label: "Score trend" }, { id: "completion", label: "Completion" }, { id: "history", label: "My attempts" }, { id: "mistakes", label: "Mistakes" }, { id: "leaderboard", label: "Leaderboard" }];
const opts = (list: readonly string[], label?: (s: string) => string) => list.map((v) => ({ value: v, label: label ? label(v) : v }));

/** Five tabs: score trend (own line bold, others faint), completion per subject, every attempt with its saved answers, mistakes per chapter, and the leaderboards. A summary strip sits on top. */
export function ProgressStage({ account, titles, names, library, yearly, onBack }: { account: string; titles: Record<string, string>; names: Record<string, string>; library: Library; yearly: YearlyLibrary; onBack: () => void }) {
  const q = useQuery({ queryKey: ["solver-progress", account] as const, queryFn: () => loadProgress(account) });
  const [tab, setTab] = useState<Tab>("progress");
  const [subject, setSubject] = useState("");
  const [chapter, setChapter] = useState("");
  const [mistakeSubject, setMistakeSubject] = useState("");
  const data = q.data;
  const label = (subj: string, ch: string | null) => chapterLabel(names, subj, ch);
  const titleOf = (id: string) => titles[id] || id;

  const mine = useMemo(() => data?.mine ?? [], [data]);
  const subjects = useMemo(() => [...new Set(mine.map((a) => a.subject))], [mine]);
  const chapters = useMemo(() => (subject ? [...new Set(mine.filter((a) => a.subject === subject).map((a) => a.chapter).filter((c): c is string => !!c))] : []), [mine, subject]);
  const scope = { subject, chapter };
  const scoped = useMemo(() => mine.filter((a) => attemptMatches(a, scope)), [mine, subject, chapter]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => {
    const { mine: m, others } = seriesByAccount(data?.all ?? [], scope, account);
    const toSeries = (id: string, labelText: string, rows: AttemptRow[], emphasis = false): Series => ({
      id, label: labelText, emphasis,
      points: rows.map((a) => ({ x: a.submitted_at ? new Date(a.submitted_at).getTime() : 0, y: pctOf(a), label: `${titleOf(a.paper_id)}: ${a.score}/${a.total_questions} (${Math.round(pctOf(a))}%)` })),
    });
    return [toSeries("me", "You", m, true), ...Object.entries(others).map(([id, rows]) => toSeries(id, "Another student", rows))];
  }, [data, subject, chapter, account, titles]); // eslint-disable-line react-hooks/exhaustive-deps

  const completed = mine.filter((a) => a.mode !== "practice" && a.score != null);
  const avg = completed.length ? Math.round(completed.reduce((t, a) => t + pctOf(a), 0) / completed.length) : null;
  const rank = data?.leaderboard.overall.findIndex((e) => e.accountId === account) ?? -1;

  if (q.isPending) return <Skeleton height={320} />;
  if (q.error) return <p role="alert" className="u2-errorbox">Couldn&apos;t load progress and leaderboard data ({q.error.message}). <Button size="sm" variant="ghost" onClick={() => void q.refetch()}>Try again</Button></p>;

  return (
    <div className="u2-solver">
      <div className="u2-rowactions"><Button variant="ghost" onClick={onBack}>← Back to library</Button></div>
      <div className="u2-strip" aria-label="Summary">
        <div><strong>{mine.length}</strong><span>Attempts</span></div>
        <div><strong>{completed.length}</strong><span>Tests scored</span></div>
        <div><strong>{avg == null ? "—" : `${avg}%`}</strong><span>Average</span></div>
        <div><strong>{rank >= 0 ? `#${rank + 1}` : "—"}</strong><span>Rank by volume</span></div>
      </div>
      <div className="u2-tabs" role="tablist" aria-label="Progress sections">
        {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>

      {(tab === "progress" || tab === "history") && (
        <div className="u2-filters">
          <Field label="Subject"><Combobox value={subject} onChange={(v) => { setSubject(v); setChapter(""); }} placeholder="All subjects" options={opts(subjects)} /></Field>
          <Field label="Chapter"><Combobox value={chapter} onChange={setChapter} placeholder="All chapters" disabled={!subject} options={opts(chapters, (c) => label(subject, c))} /></Field>
        </div>
      )}
      {tab === "progress" && (
        <>
          <LineChart series={lines} passMark={SOLID_AT} emptyText="No attempts recorded yet. Take a Test-mode quiz from the library to start tracking." />
        </>
      )}
      {tab === "completion" && <CompletionTab rows={completionFor(library, yearly, mine)} />}
      {tab === "history" && <History rows={historyRows(scoped, label)} account={account} attempts={scoped} titleOf={titleOf} />}
      {tab === "mistakes" && <Mistakes chart={data?.mistakeChart ?? {}} subject={mistakeSubject} setSubject={setMistakeSubject} label={label} />}
      {tab === "leaderboard" && data && <Board lb={data.leaderboard} account={account} titles={titles} attempts={data.all} names={names} />}
    </div>
  );
}

/** One card per subject: worksheets, then yearly papers, each as a bar (solved in full colour, tried but not yet solved lighter) with how far there is to go. */
function CompletionTab({ rows }: { rows: Completion[] }) {
  if (rows.length === 0) return <p className="u2-muted">No papers in the library yet.</p>;
  const subjects = [...new Set(rows.map((r) => r.subject))];
  const pctw = (n: number, t: number) => `${t ? (n / t) * 100 : 0}%`;
  return (
    <div className="u2-rows">
      {subjects.map((subject) => (
        <section key={subject} className="u2-done" aria-label={subject}>
          <h3>{subject}</h3>
          {rows.filter((r) => r.subject === subject).map((r) => {
            const word = r.kind === "topical" ? "Worksheets" : "Yearly papers";
            const left = togo(r);
            return (
              <div key={r.kind} className="u2-done__row">
                <div className="u2-done__head">
                  <strong>{word}</strong>
                  <span>{r.solved} of {r.total} solved</span>
                  <Badge kind={left === "All solved" ? "success" : "neutral"}>{left}</Badge>
                </div>
                <div className="u2-done__bar" role="img" aria-label={`${word}: ${r.solved} solved, ${r.tried - r.solved} tried but not solved, ${r.total - r.tried} not tried, of ${r.total}`}>
                  <span className="u2-done__solved" style={{ width: pctw(r.solved, r.total) }} />
                  <span className="u2-done__tried" style={{ width: pctw(r.tried - r.solved, r.total) }} />
                </div>
                <p className="u2-muted u2-done__note">
                  {r.tried} tried, {r.total - r.tried} not tried yet.
                  {r.questionsAsked > 0 && ` ${r.questionsRight} of ${r.questionsAsked} questions right on your best Test of each paper (${Math.round((r.questionsRight / r.questionsAsked) * 100)}%).`}
                </p>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function History({ rows, account, attempts, titleOf }: { rows: HistoryRow[]; account: string; attempts: AttemptRow[]; titleOf: (id: string) => string }) {
  const [open, setOpen] = useState<string | null>(null);
  const cols: Column<HistoryRow>[] = [
    { id: "paper", header: "Paper", tip: (r) => titleOf(r.paperId), cell: (r) => titleOf(r.paperId) },
    { id: "mode", header: "Mode", width: 70, cell: (r) => r.mode },
    { id: "chapter", header: "Chapter", width: 150, tip: (r) => r.chapter, cell: (r) => r.chapter },
    { id: "score", header: "Score", width: 70, numeric: true, cell: (r) => r.score },
    { id: "pct", header: "%", width: 56, numeric: true, cell: (r) => r.percent },
    { id: "time", header: "Time", width: 60, numeric: true, cell: (r) => r.time },
    { id: "when", header: "When", width: 150, cell: (r) => r.when },
    { id: "view", header: "Answers", width: 80, cell: (r) => (r.canView ? <Button size="sm" variant="ghost" aria-haspopup="dialog" onClick={() => setOpen(r.id as string)}>View</Button> : "—") },
  ];
  const openRow = rows.find((r) => r.id === open);
  return (
    <>
      <DataTable caption="Attempt history" rows={rows} columns={cols} rowKey={(r) => `${r.id ?? r.paperId}-${r.when}`} emptyText="No attempts yet." />
      <Sheet wide open={!!openRow} onOpenChange={(o) => { if (!o) setOpen(null); }} title={openRow ? titleOf(openRow.paperId) : "Answers"} subtitle={openRow ? `${openRow.mode}, ${openRow.score} (${openRow.percent}), ${openRow.when}` : undefined}>
        {openRow && <Answers account={account} attemptId={open as string} paperId={openRow.paperId} count={attempts.length} />}
      </Sheet>
    </>
  );
}

function Answers({ account, attemptId, paperId }: { account: string; attemptId: string; paperId: string; count: number }) {
  const q = useQuery({ queryKey: ["solver-responses", account, attemptId] as const, queryFn: () => getQuestionResponses(account, attemptId) });
  const [images, setImages] = useState<Record<string, string | "loading" | "error" | "missing">>({});
  async function show(qn: string, kind: "qp" | "ms") {
    const key = `${qn}:${kind}`;
    if (images[key] && images[key] !== "error") return setImages((p) => { const { [key]: _x, ...rest } = p; return rest; });
    setImages((p) => ({ ...p, [key]: "loading" }));
    try {
      const r = await getQuestionImage(paperId, qn, kind);
      setImages((p) => ({ ...p, [key]: r.image }));
    } catch (e) {
      // 404 = the picture does not exist (retrying cannot help); anything else may pass on a second try.
      setImages((p) => ({ ...p, [key]: e instanceof ApiError && e.status === 404 ? "missing" : "error" }));
    }
  }
  if (q.isPending) return <Skeleton height={160} label="Loading your answers" />;
  if (q.error) return <p role="alert" className="u2-form__error">Couldn&apos;t load answers: {q.error.message}</p>;
  const responses = [...(q.data.responses ?? [])].sort((a, b) => naturalQuestionSort(a.question_number, b.question_number));
  if (responses.length === 0) return <p className="u2-muted">No saved answers for this attempt.</p>;
  const verdictOf = (r: (typeof responses)[number]): { kind: "success" | "error" | "warning" | "neutral"; text: string } => {
    if (r.marks_awarded != null) return r.marks_awarded === r.marks_available ? { kind: "success", text: `${r.marks_awarded} / ${r.marks_available}` } : r.marks_awarded > 0 ? { kind: "warning", text: `${r.marks_awarded} / ${r.marks_available}` } : { kind: "error", text: `0 / ${r.marks_available}` };
    if (!r.student_answer) return { kind: "neutral", text: "Not answered" };
    if (!r.correct_answer) return { kind: "neutral", text: "Not graded" };
    return r.student_answer === r.correct_answer ? { kind: "success", text: "Correct" } : { kind: "error", text: "Incorrect" };
  };
  return (
    <div className="u2-ans" role="list" aria-label="Your answers">
      <div className="u2-ans__row u2-ans__row--head" aria-hidden="true">
        <span>Q</span><span>Your answer</span><span>Correct answer</span><span>Result</span><span />
      </div>
      {responses.map((r) => {
        const v = verdictOf(r);
        const n = r.question_number;
        const written = r.marks_awarded != null;
        return (
          <div key={n} role="listitem" className="u2-ans__item">
            <div className="u2-ans__row">
              <strong>{n}</strong>
              <span className="u2-ans__val">{written ? <span className="u2-muted">{r.student_answer_image ? "Handwritten answer (see feedback)" : r.student_answer ? "Written answer (see feedback)" : "—"}</span> : r.student_answer || "—"}{r.flagged && <span title="You flagged this question while answering"> 🚩</span>}</span>
              <span className="u2-ans__val">{written ? "—" : r.correct_answer || "—"}</span>
              <Badge kind={v.kind}>{v.text}</Badge>
              <span className="u2-rowactions u2-push">
                <Button size="sm" variant="ghost" aria-pressed={images[`${n}:qp`] !== undefined} onClick={() => void show(n, "qp")}>Question</Button>
                {written && <Button size="sm" variant="ghost" aria-pressed={images[`${n}:ms`] !== undefined} onClick={() => void show(n, "ms")}>Mark scheme</Button>}
              </span>
            </div>
            {(["qp", "ms"] as const).map((k) => {
              const img = images[`${n}:${k}`];
              if (img === undefined) return null;
              if (img === "missing") return <p key={k} className="u2-muted u2-ans__note">There is no {k === "ms" ? "mark scheme" : "question"} picture for this question.</p>;
              if (img === "error") return <p key={k} className="u2-form__error">Couldn&apos;t load the {k === "ms" ? "mark scheme" : "question"}. Press the button to try again.</p>;
              if (img === "loading") return <Skeleton key={k} height={120} label={`Loading ${k === "ms" ? "mark scheme" : "question"} ${n}`} />;
              // eslint-disable-next-line @next/next/no-img-element -- data URL from the solver service
              return <img key={k} src={img} alt={`${k === "ms" ? "Mark scheme" : "Question"} ${n}`} className="u2-contain u2-ans__img" />;
            })}
            {r.remark && <p className="u2-muted u2-ans__note">{r.remark}</p>}
            {written && (
              <details className="u2-ans__more">
                <summary>Feedback</summary>
                <Feedback answer={r.student_answer} answerImage={r.student_answer_image ? handwritingUrl(r.student_answer_image) : undefined} answerLabel={r.remark?.startsWith(SELF_PREFIX) ? "Your typed answer" : undefined} correctAnswer={r.correct_answer ?? undefined} lineFeedback={r.line_feedback} markBreakdown={r.mark_breakdown} styleChecklist={r.style_checklist} fullMarkAnswer={r.full_mark_answer} />
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** TKT-0505 (owner picked option 3, 6 Dec 2026): one card per subject, chapters ranked, every card on ONE shared 0..max scale, so a bar means the same everywhere. Bars are CSS widths in percent (no scrollbar, names wrap, redraws at any width). Past papers are left out quietly. */
function Mistakes({ chart, subject, setSubject, label }: { chart: Record<string, Record<string, number>>; subject: string; setSubject: (s: string) => void; label: (s: string, c: string | null) => string }) {
  const { chapters } = useMemo(() => splitMistakeChart(chart), [chart]); // TKT-0452: past papers are not chapters, so they are not rows
  const model = useMemo(() => buildBarModel(chapters), [chapters]); // the scale and the three dark bars come from ALL subjects, even when one is picked
  const subjects = Object.keys(chart);
  const cards = subject ? model.cards.filter((c) => c.subject === subject) : model.cards;
  const pct = (n: number) => `${(n / model.max) * 100}%`;
  const tableRows = cards.flatMap((c) => c.rows.map((r) => ({ subject: c.subject, chapter: label(c.subject, r.chapter), n: r.n })));
  return (
    <div className="u2-rows">
      <Field label="Subject"><Combobox value={subject} onChange={setSubject} placeholder="All subjects" options={opts(subjects)} /></Field>
      {cards.length === 0 && <p className="u2-muted">No mistakes recorded yet. Take a Test and the chapters to work on show up here.</p>}
      <div className="u2-mbcards">
        {cards.map((c) => (
          <section key={c.subject} className="u2-mbcard" aria-label={`Mistakes per chapter, ${c.subject}`}>
            <h3>{c.subject}</h3>
            <p className="u2-muted u2-mbcard__sub">{c.total} {c.total === 1 ? "mistake" : "mistakes"} in {c.rows.length} {c.rows.length === 1 ? "chapter" : "chapters"}</p>
            <div className="u2-mb">
              {c.rows.map((r) => {
                const name = label(c.subject, r.chapter);
                const tip = `${c.subject}, ${name}: ${r.n} ${r.n === 1 ? "mistake" : "mistakes"}`;
                return (
                  <div key={r.chapter} className="u2-mb__row">
                    <span className="u2-mb__label" title={name}>{name}</span>
                    <div className="u2-mb__plot">
                      {model.ticks.map((t) => <i key={t} className="u2-mb__grid" style={{ left: pct(t) }} aria-hidden="true" />)}
                      <div className={r.top ? "u2-mb__bar u2-mb__bar--top" : "u2-mb__bar"} style={{ width: pct(r.n) }} tabIndex={0} role="img" aria-label={tip} title={tip} />
                      <span className="u2-mb__n" style={{ left: pct(r.n) }} aria-hidden="true">{r.n}</span>
                    </div>
                  </div>
                );
              })}
              <div className="u2-mb__row u2-mb__axis" aria-hidden="true">
                <span />
                <div className="u2-mb__plot">
                  {model.ticks.map((t) => <span key={t} className="u2-mb__tick" style={{ left: pct(t) }}>{t}</span>)}
                </div>
              </div>
              <p className="u2-mb__title u2-muted" aria-hidden="true">Questions you got wrong</p>
            </div>
          </section>
        ))}
      </div>
      {tableRows.length > 0 && (
        <details className="u2-mbtable">
          <summary>Show as a table</summary>
          <DataTable
            caption="Mistakes per chapter" rows={tableRows} rowKey={(r) => `${r.subject}|${r.chapter}`} emptyText="No mistakes recorded yet."
            columns={[
              { id: "s", header: "Subject", cell: (r) => r.subject },
              { id: "c", header: "Chapter", cell: (r) => r.chapter },
              { id: "n", header: "Mistakes", width: 110, numeric: true, cell: (r) => r.n },
            ]}
          />
        </details>
      )}
    </div>
  );
}

function Board({ lb, account, titles, attempts, names }: { lb: Leaderboard; account: string; titles: Record<string, string>; attempts: AttemptRow[]; names: Record<string, string> }) {
  const [subject, setSubject] = useState("");
  const [chapter, setChapter] = useState("");
  const [paper, setPaper] = useState("");
  const info = useMemo(() => Object.fromEntries(attempts.map((a) => [a.paper_id, { subject: a.subject, chapter: a.chapter }])), [attempts]);
  const chapters = subject ? Object.keys(lb.byChapter[subject] ?? {}) : [];
  const papers = subject && chapter ? Object.keys(lb.byPaper).filter((id) => info[id]?.subject === subject && info[id]?.chapter === chapter) : [];
  const scope = paper ? lb.byPaper[paper] : chapter ? lb.byChapter[subject]?.[chapter] : subject ? lb.bySubject[subject] : undefined;
  const rank = (rows: RankEntry[] | undefined, key: "avgPercent" | "totalCorrect", suffix = "") => (
    <DataTable
      caption={key === "avgPercent" ? "By average score" : "By total correct"} rows={(rows ?? []).slice(0, 10)} rowKey={(e) => e.accountId} emptyText="No attempts yet."
      columns={[
        { id: "n", header: "#", width: 40, cell: (e) => (rows ?? []).indexOf(e) + 1 },
        { id: "s", header: "Student", cell: (e) => <strong className={e.accountId === account ? "u2-strong" : ""}>{e.name}{e.accountId === account ? " (you)" : ""}</strong> },
        { id: "v", header: key === "avgPercent" ? "Avg %" : "Total correct", width: 110, numeric: true, cell: (e) => `${e[key]}${suffix}` },
        { id: "a", header: "Attempts", width: 90, numeric: true, cell: (e) => e.attempts },
      ]}
    />
  );
  return (
    <div className="u2-rows">
      <div className="u2-grid3">
        <Field label="Subject"><Combobox value={subject} onChange={(v) => { setSubject(v); setChapter(""); setPaper(""); }} placeholder="Overall (all subjects)" options={opts(Object.keys(lb.bySubject ?? {}))} /></Field>
        <Field label="Chapter"><Combobox value={chapter} onChange={(v) => { setChapter(v); setPaper(""); }} placeholder="All chapters" disabled={!subject} options={opts(chapters, (c) => chapterLabel(names, subject, c))} /></Field>
        <Field label="Paper"><Combobox value={paper} onChange={setPaper} placeholder="All papers" disabled={!chapter} options={opts(papers, (id) => titles[id] || id)} /></Field>
      </div>
      {subject ? (
        <>
          <h3>By average score</h3>
          {rank(scope?.byAvgPercent, "avgPercent", "%")}
          <h3>By total correct</h3>
          {rank(scope?.byTotalCorrect, "totalCorrect")}
        </>
      ) : (
        <>
          <h3>By volume</h3>
          <DataTable
            caption="By volume" rows={(lb.overall ?? []).slice(0, 10)} rowKey={(e) => e.accountId} emptyText="No attempts yet."
            columns={[
              { id: "n", header: "#", width: 40, cell: (e) => (lb.overall ?? []).indexOf(e) + 1 },
              { id: "s", header: "Student", cell: (e) => <strong className={e.accountId === account ? "u2-strong" : ""}>{e.name}{e.accountId === account ? " (you)" : ""}</strong> },
              { id: "a", header: "Attempts", width: 90, numeric: true, cell: (e) => e.attempts },
              { id: "p", header: "Unique papers", width: 110, numeric: true, cell: (e) => e.uniquePapers },
              { id: "q", header: "Unique questions", width: 130, numeric: true, cell: (e) => e.uniqueQuestions },
            ]}
          />
        </>
      )}
    </div>
  );
}
