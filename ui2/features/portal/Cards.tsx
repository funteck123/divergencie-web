"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { formatInternationalNumber } from "@/lib/countryCodes";
import { formatRate, getImpersonatorInfo } from "@/lib/client";
import { timezoneLabel } from "@/lib/timezones";
import { Button, LinkButton } from "@/ui2/components/Button";
import { Combobox } from "@/ui2/components/Combobox";
import { useMediaQuery } from "@/ui2/lib/useMediaQuery";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/ui2/queries/client";
import type { GuideRecord, UserRecord } from "@/ui2/queries/types";
import { Sessions } from "./Sessions";
import { occurrencesText, showUserFeature, splitByState, weekly, type EnrolledService, type EnrollmentView } from "./portalLogic";
import "@/ui2/features/accounts/accounts.css";
import "./portal.css";

/** The page title every portal shows first, as every Management page does (one h1 per page, and screen readers get a page heading). */
export function PortalTitle({ children = "My Dashboard" }: { children?: ReactNode }) {
  return <h1>{children}</h1>;
}

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="u2-box">
      <div className="u2-toolbar">
        <h2>{title}</h2>
        {actions && <span className="u2-toolbar__new">{actions}</span>}
      </div>
      {children}
    </section>
  );
}

// TKT-0473: a plain link, so a row with a link is no taller than a row with text.
const link = (url?: string) => (url ? <a href={url} target="_blank" rel="noreferrer" title={url}>Open ↗</a> : "—");

/** TKT-0461: which block of the My Info panel each detail belongs to. A detail with no entry here is shown under Account, so none can go missing. */
const INFO_GROUPS: [string, string[]][] = [
  ["Account", ["Account ID", "Name", "Type", "Status"]],
  ["Study", ["Course", "Batch", "School", "Linked children"]],
  ["Work", ["Role", "Department", "Passport / IC Number"]],
  ["Contact", ["Email", "WhatsApp Number", "Parent WhatsApp Number"]],
  ["Region", ["Location", "Timezone", "Currency"]],
  ["Links", ["Timesheet", "Progress Tracker", "Work Folder"]],
];

export function infoGroups<V>(rows: readonly [string, V][]): { name: string; rows: [string, V][] }[] {
  const known = new Set(INFO_GROUPS.flatMap(([, keys]) => keys));
  return INFO_GROUPS.map(([name, keys]) => ({
    name,
    rows: [...keys.flatMap((key) => rows.filter(([k]) => k === key)), ...(name === "Account" ? rows.filter(([k]) => !known.has(k)) : [])],
  })).filter((g) => g.rows.length > 0);
}

/** The person's own details. Which rows show depends on the account type, as in classic. */
export function MyInfoCard({ user, linkedChildren }: { user: UserRecord; linkedChildren?: readonly UserRecord[] }) {
  const t = user.UserType;
  const rows: [string, ReactNode][] = [["Account ID", user.UserID], ["Name", user.Name], ["Type", t], ["Status", user.Status]];
  if (["Student", "Teacher", "Staff", "Ambassador"].includes(t)) rows.push(["Timezone", timezoneLabel(user.Timezone) as string]);
  if (t === "Student") rows.push(["Course", user.Course || "—"]);
  if (["Student", "Teacher"].includes(t)) rows.push(["Batch", user.Batch || "—"]);
  if (["Teacher", "Staff", "Ambassador"].includes(t)) {
    rows.push(["Role", user.Role || "—"], ["Department", user.Department || "—"], ["Passport / IC Number", user.PassportNumber || "—"], ["WhatsApp Number", formatInternationalNumber(user.WhatsAppNumber) || "—"], ["Email", user.Email || "—"]);
  }
  rows.push(["Currency", user.Currency || "INR"]);
  if (t === "Student")
    rows.push(["WhatsApp Number", formatInternationalNumber(user.WhatsAppNumber) || "—"], ["Parent WhatsApp Number", formatInternationalNumber(user.ParentWhatsAppNumber) || "—"], ["Email", user.Email || "—"], ["School", user.School || "—"], ["Location", user.Location || "—"], ["Timesheet", link(user.TimesheetURL)], ["Progress Tracker", link(user.ProgressTrackerURL)]);
  if (t === "Staff") rows.push(["Work Folder", link(user.WorkFolderURL)], ["Timesheet", link(user.TimesheetURL)]);
  if (linkedChildren) rows.push(["Linked children", linkedChildren.length ? linkedChildren.map((c) => `${c.Name} (${c.UserID})`).join(", ") : "—"]);
  const groups = infoGroups(rows.filter(([k, v]) => !(k === "Status" && !v))); // an account with no status shows no empty "Status —" (TKT-0425)
  return (
    <Card title="My Info">
      <div className="u2-info">
        {groups.map((g) => (
          <section key={g.name} className={g.name === "Region" || g.name === "Links" ? "u2-info__group u2-info__group--strip" : "u2-info__group"} aria-label={g.name}>
            <h3 className="u2-info__name">{g.name}</h3>
            <dl className="u2-info__list">
              {g.rows.map(([k, v], i) => (
                <div key={`${k}${i}`}>
                  <dt>{k}</dt>
                  <dd>{v ?? "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Card>
  );
}

export function EnrollmentsCard({ services, labels }: { services: readonly EnrolledService[]; labels?: Record<string, string> }) {
  const [q, setQ] = useState("");
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);
  const narrow = useMediaQuery("(max-width: 767px)");
  // TKT-0525: only the active enrollments by default; paused and ended ones show when picked, never mixed with the active ones
  const [view, setView] = useState<EnrollmentView>("active");
  const split = useMemo(() => splitByState(services), [services]);
  const mixed = split.counts.paused + split.counts.ended > 0;
  const shown = split.by[mixed ? view : "active"];
  const rows = useMemo(() => shown.filter((s) => !q.trim() || (s.Name || "").toLowerCase().includes(q.trim().toLowerCase())), [shown, q]);
  const cols: Column<EnrolledService>[] = [
    { id: "name", header: "Service", width: 172, sortValue: (s) => s.Name, tip: (s) => s.Name,
      // TKT-0632: cut short; moving the mouse across it slides the name to show the rest
      cell: (s) => (
        <span className="u2-hscroll" onMouseMove={(e) => { const el = e.currentTarget, r = el.getBoundingClientRect(); el.scrollLeft = (el.scrollWidth - el.clientWidth) * Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width - 0.1) / 0.8)); }} onMouseLeave={(e) => { e.currentTarget.scrollLeft = 0; }}>
          {s.Name}
        </span>
      ) },
    // Only when it applies: a service with no named batch (a role, a booklet) has nothing to show.
    ...(services.some((s) => s._myBatch) ? [{ id: "batch", header: "Batch", width: 52, sortValue: (s: EnrolledService) => s._myBatch, cell: (s: EnrolledService) => s._myBatch || "—" }] : []),
    { id: "type", header: "Type", width: 66, cell: (s) => s.Type },
    { id: "rate", header: "Rate", width: 80, cell: (s) => formatRate(s._myRate) as string },
    { id: "occ", header: "Occurrences", width: 344, tip: (s) => occurrencesText(s), cell: (s) => <Sessions service={s} labels={labels} /> },
    // takes the room left over, so the columns before it keep their widths on a wide screen (a table only: cards have no columns)
    ...(narrow ? [] : [{ id: "rest", header: "", cell: () => null }]),
  ];
  // TKT-0567 (owner picked 1C, 14 Dec 2026): title, status dropdown, Filter, Group by and search share one line.
  return (
    <section className="u2-box">
      <div className="u2-toolbar u2-enrolbar">
        <h2>My Enrollments</h2>
        <span className="u2-enrolbar__end">
          {mixed && (
            <span className="u2-enrolbar__state">
              <Combobox aria-label="Enrollment state" value={view} onChange={(v) => setView((v || "active") as EnrollmentView)}
                options={(["active", "paused", "ended"] as const).map((k) => ({ value: k, label: `${k[0]!.toUpperCase()}${k.slice(1)} · ${split.counts[k]}` }))} />
            </span>
          )}
          <div ref={setToolsSlot} />
          <input type="search" className="u2-search" placeholder="Search service…" aria-label="Search enrollments" value={q} onChange={(e) => setQ(e.target.value)} />
        </span>
      </div>
      <DataTable toolsInto={toolsSlot} caption="My enrollments" rows={rows} columns={cols} rowKey={(s) => s._key} initialSort={{ id: "name", dir: "asc" }} emptyText={services.length === 0 ? "No enrollments yet. Ask Management to enroll you in a Service." : mixed && shown.length === 0 ? `No ${view} enrollments.` : "No matches."} />
    </section>
  );
}

export function GuidesCard({ guides }: { guides?: readonly GuideRecord[] }) {
  if (!guides || guides.length === 0) return null;
  return (
    <Card title="Guides">
      <div className="u2-checks">
        {guides.map((g) => (
          <a key={g.GuideID} className="u2-pill" href={g.Url} target="_blank" rel="noopener noreferrer">{g.Name}</a>
        ))}
      </div>
    </Card>
  );
}

const SERVICE_FEATURES = [{ slug: "recordings", label: "Recordings", linkField: "RecordingsLink", toggleKey: "recordings" }, { slug: "gcr", label: "Google Classroom", linkField: "GCRLink", toggleKey: "gcr" }];
const USER_FEATURES = [{ slug: "timesheet", label: "DC Timesheet", toggleKey: "timesheet", linkField: "TimesheetURL" }, { slug: "progress-tracker", label: "DC Progress Tracker", toggleKey: "progressTracker", linkField: "ProgressTrackerURL" }];
const DEFAULT_TOGGLES: Record<string, boolean> = { recordings: false, syllabus: true, worksheets: true, gcr: true, timesheet: true, progressTracker: true };

/** Resource buttons for the person and for each enrolled service, switched on and off by Management for everyone. */
export function ResourcesCard({ services, user, showExternalTools = false }: { services: readonly EnrolledService[]; user: UserRecord; showExternalTools?: boolean }) {
  const toggles = useQuery({ queryKey: ["resource-toggles-public"] as const, queryFn: async () => (await apiFetch<{ toggles: Record<string, boolean> }>("/api/resource-toggles")).toggles, retry: false });
  const t = toggles.data ?? DEFAULT_TOGGLES; // a failed fetch keeps the all-on-except-recordings default
  // TKT-0600 (owner): where the trial DC Study Resources page is open (teachers, Management, "view as"), the Google Classroom and Recordings buttons per subject live there, so
  // they are hidden here. The code stays: students cannot open the trial page yet, so they keep these buttons until it replaces the current page.
  const devPage = user.UserType === "Teacher" || user.UserType === "Management" || !!getImpersonatorInfo();
  return (
    <Card title="Resources">
      <div className="u2-checks">
        {USER_FEATURES.filter((f) => showUserFeature(f, t, user as unknown as Record<string, unknown>)).map((f) => {
          const ext = (user[f.linkField] as string | undefined) || "";
          return <Link key={f.slug} className="u2-pill" href={`/v2/resources/${f.slug}${ext ? `?${new URLSearchParams({ link: ext })}` : ""}`}>{f.label}</Link>;
        })}
        {showExternalTools && (
          <Link className="u2-pill" href="/v2/syllabus">DC Syllabus Viewer</Link>
        )}
        {showExternalTools && (
          <Link className="u2-pill" href="/v2/question-solver">DC Question Solver</Link>
        )}
        {showExternalTools && (
          <Link className="u2-pill" href="/v2/study-resources">DC Study Resources</Link>
        )}
        {showExternalTools && user.UserType === "Management" && (
          <Link className="u2-pill" href="/v2/documentation">Documentation</Link>
        )}
        {showExternalTools && (
          <Link className="u2-pill" href="/v2/recordings">DC Recordings</Link>
        )}
        {devPage && (
          <Link className="u2-pill" href="/v2/study-resources-dev">DC Study Resources (dev)</Link>
        )}
        <a className="u2-pill" href="/whiteboard.html">DC Whiteboard</a>
      </div>
      {services.length === 0 ? (
        <p className="u2-muted">No enrollments yet.</p>
      ) : devPage ? null : (
        <div className="u2-rows">
          {services.map((s) => (
            <div key={s._key} className="u2-subsection">
              <strong className="u2-strong">{s.Name}{s._myBatch ? ` · ${s._myBatch}` : ""}</strong>
              <div className="u2-checks">
                {SERVICE_FEATURES.filter((f) => t[f.toggleKey]).map((f) => {
                  const ext = (s[f.linkField] as string | undefined) || "";
                  const p = new URLSearchParams({ serviceId: s.ServiceID, serviceName: s.Name });
                  if (ext) p.set("link", ext);
                  return <Link key={f.slug} className="u2-pill" href={`/v2/resources/${f.slug}?${p}`}>{f.label}</Link>;
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Staff have two direct links instead of the Resources buttons. */
export function StaffResourcesCard({ user }: { user: UserRecord }) {
  return (
    <Card title="Resources">
      <div className="u2-checks">
        {[["DC Work Folder", "WorkFolderURL"], ["DC Timesheet", "TimesheetURL"]].map(([label, field]) => {
          const url = user[field as string] as string | undefined;
          return url ? <a key={field} className="u2-pill" href={url} target="_blank" rel="noreferrer">{label}</a> : <span key={field} className="u2-pill u2-pill--off" title="Not set yet. Ask Management." aria-disabled="true">{label}</span>;
        })}
        <a className="u2-pill" href="/whiteboard.html">DC Whiteboard</a>
      </div>
    </Card>
  );
}

/** Weekly view: recurring slots per weekday. */
export function WeeklyGrid({ services }: { services: readonly EnrolledService[] }) {
  const w = weekly(services);
  if (!w.hasAny) return <p className="u2-muted">No recurring occurrences yet.{w.unscheduled > 0 && ` (${w.unscheduled} not scheduled yet)`}</p>;
  return (
    <>
      {w.unscheduled > 0 && <p className="u2-muted">{w.unscheduled} enrollment{w.unscheduled === 1 ? "" : "s"} not scheduled yet, not shown below.</p>}
      <div className="u2-week">
        {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => (
          <div key={d} className="u2-week__day">
            <div className="u2-muted">{d.slice(0, 3)}</div>
            {(w.byDay.get(d) ?? []).map((o, i) => (
              <span key={i} className="u2-chip u2-chip--info">{o.Time} {o.serviceLabel} ({o.Duration}h){o.Facilitator ? ` · ${o.Facilitator}` : ""}</span>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function ScheduleImageView({ userId, userName }: { userId: string; userName: string }) {
  return (
    <div className="u2-rows">
      <div className="u2-imagebox">
        {/* eslint-disable-next-line @next/next/no-img-element -- the route needs the caller's own session cookie; the Next image optimizer would not forward it */}
        <img src={`/api/schedule/image?userId=${userId}`} alt={`${userName}'s schedule`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      </div>
      <LinkButton href={`/api/schedule/image?userId=${userId}&download=1`} download={`DC_Schedule_${userName}.png`}>Download PNG</LinkButton>
    </div>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return <Button variant="ghost" onClick={onClick}>← Back</Button>;
}
