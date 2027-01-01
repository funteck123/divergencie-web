"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CircleHelp, Clock, FileText, FolderOpen, GraduationCap, LineChart, PenSquare, Video } from "lucide-react";
import { getImpersonatorInfo } from "@/lib/client";
import { showUserFeature, type EnrolledService } from "@/ui2/features/portal/portalLogic";
import { apiFetch } from "@/ui2/queries/client";
import type { GuideRecord, UserRecord } from "@/ui2/queries/types";

const PERSONAL = [{ slug: "timesheet", label: "DC Timesheet", toggleKey: "timesheet", linkField: "TimesheetURL", Icon: Clock }, { slug: "progress-tracker", label: "DC Progress Tracker", toggleKey: "progressTracker", linkField: "ProgressTrackerURL", Icon: LineChart }] as const;
const PER_SERVICE = [{ slug: "recordings", label: "Recordings", linkField: "RecordingsLink", toggleKey: "recordings", Icon: Video }, { slug: "gcr", label: "Google Classroom", linkField: "GCRLink", toggleKey: "gcr", Icon: GraduationCap }] as const;
const PAGES = [["/v2/syllabus", "DC Syllabus Viewer", BookOpen], ["/v2/recordings", "DC Recordings", Video], ["/v2/question-solver", "DC Question Solver", CircleHelp], ["/v2/study-resources", "DC Study Resources", FolderOpen]] as const;
const DEFAULTS: Record<string, boolean> = { recordings: false, syllabus: true, worksheets: true, gcr: true, timesheet: true, progressTracker: true };

/** "Resources & Guides": every button the current page's two cards offer, in one, each with an icon. */
export function ResourcesSection({ services, user, guides }: { services: readonly EnrolledService[]; user: UserRecord; guides?: readonly GuideRecord[] }) {
  // same key as the current page, so the two share one fetch
  const toggles = useQuery({ queryKey: ["resource-toggles-public"] as const, queryFn: async () => (await apiFetch<{ toggles: Record<string, boolean> }>("/api/resource-toggles")).toggles, retry: false });
  const t = toggles.data ?? DEFAULTS;
  const devPage = !!getImpersonatorInfo(); // TKT-0600: where the trial study page is open, the per-subject buttons live there
  return (
    <section className="v3-card" data-tour="resources" aria-label="Resources and guides">
      <h2>Resources &amp; Guides</h2>
      <div className="v3-pills">
        {PERSONAL.filter((f) => showUserFeature(f, t, user as unknown as Record<string, unknown>)).map(({ slug, label, linkField, Icon }) => {
          const ext = (user[linkField] as string | undefined) || "";
          return <Link key={slug} className="u2-pill v3-pill" href={`/v2/resources/${slug}${ext ? `?${new URLSearchParams({ link: ext })}` : ""}`}><Icon size={14} aria-hidden="true" />{label}</Link>;
        })}
        {PAGES.map(([href, label, Icon]) => <Link key={href} className="u2-pill v3-pill" href={href}><Icon size={14} aria-hidden="true" />{label}</Link>)}
        {devPage && <Link className="u2-pill v3-pill" href="/v2/study-resources-dev"><FolderOpen size={14} aria-hidden="true" />DC Study Resources (dev)</Link>}
        <a className="u2-pill v3-pill" href="/whiteboard.html"><PenSquare size={14} aria-hidden="true" />DC Whiteboard</a>
        {guides?.map((g) => <a key={g.GuideID} className="u2-pill v3-pill" href={g.Url} target="_blank" rel="noopener noreferrer"><FileText size={14} aria-hidden="true" />{g.Name}</a>)}
      </div>
      {!devPage && services.map((s) => (
        <div key={s._key} className="v3-pills">
          <span className="u2-muted">{s.Name}{s._myBatch ? ` · ${s._myBatch}` : ""}</span>
          {PER_SERVICE.filter((f) => t[f.toggleKey]).map(({ slug, label, linkField, Icon }) => {
            const p = new URLSearchParams({ serviceId: s.ServiceID, serviceName: s.Name });
            const ext = (s[linkField] as string | undefined) || "";
            if (ext) p.set("link", ext);
            return <Link key={slug} className="u2-pill v3-pill" href={`/v2/resources/${slug}?${p}`}><Icon size={14} aria-hidden="true" />{label}</Link>;
          })}
        </div>
      ))}
    </section>
  );
}
