import { sessionGroups, type EnrolledService } from "./portalLogic";
import "./portal.css";

/** "Monday 19:30" reads "Mon 19:30" (TKT-0473). */
const shortDay = (when: string) => when.replace(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*day\b/, "$1");
/** "Mohammad Shahid Akhtar" reads "MSA"; the full name stays for hover and screen readers. */
const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).join("");

/**
 * A service's weekly sessions as one small chip each ("Sunday 20:30 · 1h"), with the teacher's name once under the chips they teach,
 * instead of one long comma-joined line that the table cut off (TKT-0359).
 */
export function Sessions({ service }: { service: Pick<EnrolledService, "_myOccurrences"> }) {
  const groups = sessionGroups(service);
  if (groups.length === 0) return <span className="u2-muted">Not scheduled yet</span>;
  return (
    <div className="u2-sessions">
      {groups.map((g) => (
        <div key={g.facilitator || "none"} className="u2-sessions__group">
          <ul className="u2-sessions__list" aria-label={g.facilitator ? `Sessions with ${g.facilitator}` : "Sessions"}>
            {g.sessions.map((s, i) => (
              <li key={`${s.when}-${i}`} className="u2-sessions__chip">
                <span>{shortDay(s.when)}</span>
                <span className="u2-sessions__hours">{s.hours}</span>
              </li>
            ))}
          </ul>
          {g.facilitator && <abbr className="u2-sessions__who" title={g.facilitator}>{initials(g.facilitator)}<span className="u2-visually-hidden"> ({g.facilitator})</span></abbr>}
        </div>
      ))}
    </div>
  );
}
