"use client";

import { useState } from "react";
import { formatRate } from "@/lib/client";
import { Button } from "@/ui2/components/Button";
import { sessionGroups, splitByState, type EnrolledService } from "@/ui2/features/portal/portalLogic";

/** "Mon & Wed 19:30 · 1h" when the days share a time; otherwise each time on its own. */
export function whenLine(sessions: { when: string; hours: string }[]): string {
  const byTime = new Map<string, string[]>();
  for (const s of sessions) {
    const [day, ...time] = s.when.split(" ");
    const key = `${time.join(" ")} · ${s.hours}`;
    byTime.set(key, [...(byTime.get(key) ?? []), day!.slice(0, 3)]);
  }
  return [...byTime].map(([time, days]) => `${days.join(" & ")} ${time}`).join(", ");
}

/** "My Enrollments": one small card per course. Paused and ended ones stay behind a button, as on the current page. */
export function CoursesSection({ services, labels }: { services: readonly EnrolledService[]; labels?: Record<string, string> }) {
  const [all, setAll] = useState(false);
  const split = splitByState(services);
  const others = split.counts.paused + split.counts.ended;
  const shown = all ? services : split.by.active;
  return (
    <section className="v3-card" data-tour="enrollments" aria-label="My Enrollments">
      <div className="v3-head">
        <h2>My Enrollments</h2>
        {others > 0 && <Button size="sm" variant="ghost" aria-pressed={all} onClick={() => setAll(!all)}>{all ? "Active only" : `Show paused and ended (${others})`}</Button>}
      </div>
      {shown.length === 0 && <p className="u2-muted">No enrollments yet. Ask Management to enroll you in a Service.</p>}
      <ul className="v3-list">
        {shown.map((s) => (
          <li key={s._key} className="v3-item u2-cards__item">
            <strong>{s.Name}</strong>
            <span className="v3-pills">
              {[s._myBatch && `Batch: ${s._myBatch}`, s.Type, String(formatRate(s._myRate) ?? "")].filter(Boolean).map((chip) => <span key={chip} className="v3-tag">{chip}</span>)}
            </span>
            {sessionGroups(s).length === 0 ? <span className="u2-muted">Not scheduled yet</span> : sessionGroups(s).map((g) => (
              <div key={g.facilitator} className="v3-head">
                <span className="u2-muted">{labels?.[g.facilitator] ?? g.facilitator}</span>
                <span className="u2-muted">{whenLine(g.sessions)}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
