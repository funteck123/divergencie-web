"use client";

import { ClipboardList } from "lucide-react";
import { useState } from "react";
import { formatDate, formatDay } from "@/lib/formatDate";
import { GROUP_COLORS } from "@/lib/client";
import { normalizeTimezone, tzAbbrFor } from "@/lib/timezones";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { Combobox } from "@/ui2/components/Combobox";
import { PeekBox } from "@/ui2/components/DataTable";
import { Sheet } from "@/ui2/components/Sheet";
import { ScheduleImageView, WeeklyGrid } from "@/ui2/features/portal/Cards";
import { SuggestReschedule } from "@/ui2/features/portal/Controls";
import { inRange, myAttendance, type EnrolledService, type Range } from "@/ui2/features/portal/portalLogic";
import { ScheduleCalendar } from "@/ui2/features/schedule/ScheduleCalendar";
import { SessionAttendance } from "@/ui2/features/schedule/SessionAttendance";
import type { AttendanceItem, RescheduleRequest, ScheduleItem } from "@/ui2/queries/types";

type View = "weekly" | "calendar" | "list" | "image";
const VIEWS: { id: View; label: string }[] = [{ id: "weekly", label: "Weekly" }, { id: "calendar", label: "Calendar" }, { id: "list", label: "List" }, { id: "image", label: "Image" }];
const RANGES: { value: Range; label: string }[] = [{ value: "upcoming", label: "Upcoming" }, { value: "last7", label: "Last 7 days" }, { value: "last30", label: "Last 30 days" }, { value: "all", label: "All" }];

interface Props {
  user: { UserID: string; Name: string; Timezone?: string };
  services: readonly EnrolledService[];
  scheduleItems: readonly ScheduleItem[];
  attendance: readonly AttendanceItem[];
  requests: readonly RescheduleRequest[];
  onChanged: () => void;
}

/** "My Schedule": each class as a three-line card in a box showing two and a half; the other views as on the current page. */
export function ScheduleSection({ user, services, scheduleItems, attendance, requests, onChanged }: Props) {
  const [view, setView] = useState<View>("list");
  const [range, setRange] = useState<Range>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const tz = normalizeTimezone(user.Timezone);
  const rows = scheduleItems.filter((s) => inRange(s, range)).sort((a, b) => (a.Date + a.Time).localeCompare(b.Date + b.Time));
  const open = scheduleItems.find((s) => s.ScheduleID === openId) ?? null;
  const panel = (id: string, s: { Duration: number | string }) => <SessionAttendance scheduleId={id} duration={s.Duration} viewerUserId={user.UserID} viewerType="Student" onLogged={onChanged} />;

  return (
    <section className="v3-card" data-tour="schedule" aria-label="My Schedule">
      <div className="v3-head">
        <h2>My Schedule</h2>
        <div className="u2-seg" role="group" aria-label="Schedule view">
          {VIEWS.map((v) => <button key={v.id} type="button" className="u2-seg__btn" aria-pressed={view === v.id} data-on={view === v.id} onClick={() => setView(v.id)}>{v.label}</button>)}
        </div>
      </div>
      {view === "weekly" ? (
        <WeeklyGrid services={services} />
      ) : view === "image" ? (
        <ScheduleImageView userId={user.UserID} userName={user.Name} />
      ) : view === "calendar" ? (
        <ScheduleCalendar scheduleItems={scheduleItems} attendanceItems={attendance} viewerTz={tz} portalColor={(GROUP_COLORS as Record<string, string>).Student} renderExpanded={panel} />
      ) : (
        <>
          <div className="v3-range"><Combobox aria-label="Date range" value={range} onChange={(v) => setRange(v as Range)} options={RANGES} /></div>
          {rows.length === 0 ? (
            <p className="u2-muted">{scheduleItems.length === 0 ? "No sessions yet. Ask Management to enroll you in a Service." : "No sessions in this date range."}</p>
          ) : (
            <PeekBox count={2.5}>
              <ul className="v3-list" aria-label="Sessions">
                {rows.map((s) => {
                  const a = myAttendance(attendance, s.ScheduleID, user.UserID);
                  const hours = Number(s.Duration);
                  return (
                    <li key={s.ScheduleID} className="v3-item u2-cards__item">
                      <strong>{s.ServiceName}</strong>
                      <div className="v3-head">
                        <span className="u2-muted">{formatDay(s.Date) as string}, {formatDate(s.Date) as string} · {s.Time} {tzAbbrFor(s.Date, tz)}</span>
                        <span className="u2-muted">{hours} {hours === 1 ? "hour" : "hours"}</span>
                      </div>
                      <span className="u2-muted">{s.Facilitator || "—"}</span>
                      <div className="v3-actions">
                        <Button size="sm" variant="ghost" onClick={() => setOpenId(s.ScheduleID)}>
                          {a ? <Badge kind={a.Status === "Present" ? "success" : a.Status === "Late" ? "warning" : "error"}>{a.Status} · {a.LoggedDuration}h</Badge> : <><ClipboardList size={14} aria-hidden="true" /> Log…</>}
                        </Button>
                        <SuggestReschedule slot={s} userId={user.UserID} pending={requests.find((r) => r.ScheduleItemID === s.ScheduleID)} onSubmitted={onChanged} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </PeekBox>
          )}
        </>
      )}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)} title="Attendance" subtitle={open ? `${open.ServiceName} · ${formatDate(open.Date) as string}` : undefined} wide>
        {open && panel(open.ScheduleID, open)}
      </Sheet>
    </section>
  );
}
