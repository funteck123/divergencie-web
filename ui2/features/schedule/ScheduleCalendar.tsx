"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { GROUP_COLORS, groupGradient, getCurrentUser, normalizeGroup } from "@/lib/client";
import { copyToClipboard } from "@/ui2/lib/clipboard";
import { useTemplates } from "@/ui2/queries/templates";
import { REMINDER_TEMPLATE_NAME, reminderMessage } from "./reminderMessage";
import { readableText } from "@/ui2/lib/contrast";
import { normalizeTimezone, tzAbbrFor } from "@/lib/timezones";
import { Button, LinkButton } from "@/ui2/components/Button";
import type { AttendanceItem, ScheduleItem } from "@/ui2/queries/types";
import { MiniAttendanceForm } from "./MiniAttendanceForm";
import { attendanceFor, attendanceMark, chipText, occurrenceNumbers } from "./scheduleLogic";
import "@/ui2/components/ConfirmDialog.css";
import "./schedule.css";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_LABELS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const VISIBLE_PER_CELL = 3;
const fmt = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export interface ScheduleCalendarProps {
  /** The class popup shows a greyed-out "Recording" marked "Coming soon", in one row with the other two (the trial student page). */
  recordingSoon?: boolean;
  scheduleItems: readonly ScheduleItem[];
  attendanceItems: readonly AttendanceItem[];
  /** Quick log from a chip (teacher and student calendars). */
  onLogAttendance?: (scheduleId: string, status: string, hrs: number | string) => Promise<void> | void;
  readOnly?: boolean;
  /** Draw the previous, Today, next buttons and the month name in this element (a slot on the page's own toolbar) instead of above the grid (TKT-0486). null: the slot is not ready yet. */
  navInto?: HTMLElement | null;
  /** One colour band per account group a service is open to (the admin calendars). */
  colorByGroup?: boolean;
  /** One colour for every chip (a role's own portal colour). */
  portalColor?: string;
  /** Panel shown under a clicked chip (the full attendance panel). */
  renderExpanded?: (scheduleId: string, item: ScheduleItem) => ReactNode;
  viewerTz?: string;
}

/** Month grid. Up to three sessions per day, "+N more" opens the whole day. Chips are real buttons with a full-text label. */
/** Same grey the classic UI uses for a group with no colour of its own (lib/client.js groupGradient). Data colour, not a theme colour. */
const GROUP_FALLBACK_COLOR = "#6b7280"; // design-lint: allow

export function ScheduleCalendar({ navInto, scheduleItems, attendanceItems, onLogAttendance, readOnly = false, colorByGroup = false, portalColor, renderExpanded, viewerTz, recordingSoon = false }: ScheduleCalendarProps) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  // A session opened from a day cell shows its panel in a dialog: the cell is a small box that clips anything taller or wider than itself (TKT-0383).
  const [panelId, setPanelId] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const m = new Map<string, ScheduleItem[]>();
    for (const s of scheduleItems) m.set(s.Date, [...(m.get(s.Date) ?? []), s]);
    for (const list of m.values()) list.sort((a, b) => a.Time.localeCompare(b.Time));
    return m;
  }, [scheduleItems]);
  const occ = useMemo(() => occurrenceNumbers(scheduleItems), [scheduleItems]);
  // TKT-0485: Copy reminder, from the saved class reminder template. Only people allowed to read templates ask for them.
  const role = typeof window === "undefined" ? "" : (getCurrentUser() as { UserType?: string } | null)?.UserType ?? "";
  const templates = useTemplates(["Management", "Staff", "Teacher"].includes(role));
  const reminderBody = templates.data?.find((x) => REMINDER_TEMPLATE_NAME.test(x.Name))?.Body;
  const copyReminder = async (sessions: readonly ScheduleItem[], date: string) => {
    if (!reminderBody) return;
    try {
      await copyToClipboard(reminderMessage(reminderBody, sessions, date, todayStr));
      toast.success("Reminder copied.");
    } catch {
      toast.error("Could not copy the reminder.");
    }
  };
  const panelItem = panelId ? scheduleItems.find((x) => x.ScheduleID === panelId) : undefined;

  /** What a session shows when opened: the full attendance panel, or the quick log form. */
  function panelBody(s: ScheduleItem) {
    return renderExpanded ? (
      renderExpanded(s.ScheduleID, s)
    ) : (
      <MiniAttendanceForm
        defaultHrs={s.Duration}
        onSubmit={async (status, hrs) => {
          await onLogAttendance?.(s.ScheduleID, status, hrs);
          setExpandedId(null);
          setPanelId(null);
        }}
      />
    );
  }

  function chip(s: ScheduleItem, truncate: boolean) {
    const att = attendanceFor(attendanceItems, s.ScheduleID);
    const tone = !att ? "info" : att.Status === "Present" ? "good" : att.Status === "Late" ? "late" : "bad";
    const clickable = renderExpanded ? true : !readOnly && !att;
    const groups = normalizeGroup(s.ServiceGroup) as string[];
    const style = colorByGroup ? { background: groupGradient(groups) as string, color: readableText(groups.map((g) => (GROUP_COLORS as Record<string, string>)[g] ?? GROUP_FALLBACK_COLOR)) } : portalColor ? { background: `color-mix(in srgb, ${portalColor} 65%, var(--u2-color-text))`, color: "var(--u2-color-on-brand)" } : undefined; // TKT-0470: dark text on the bright colour was hard to read
    const tz = tzAbbrFor(s.Date, viewerTz || normalizeTimezone(s.Timezone));
    const parts = { time: s.Time, tz, name: s.ServiceName, occurrence: occ.get(s.ScheduleID), facilitator: s.Facilitator };
    const mark = attendanceMark(att?.Status);
    const label = chipText({ mark, ...parts });
    const fullLabel = `${chipText({ mark: "", ...parts })}${att ? ` · ${att.Status}` : ""}`;
    return (
      <div key={s.ScheduleID}>
        <button
          type="button"
          className={`u2-chip u2-chip--${style ? "solid" : tone}${truncate ? " u2-chip--cut" : ""}`}
          style={style}
          disabled={!clickable}
          title={`${fullLabel} — ${groups.join(" + ")}`}
          aria-label={fullLabel}
          aria-expanded={clickable && !truncate ? expandedId === s.ScheduleID : undefined}
          aria-haspopup={clickable && truncate ? "dialog" : undefined}
          onClick={(e) => {
            e.stopPropagation();
            if (!clickable) return;
            if (truncate) setPanelId(panelId === s.ScheduleID ? null : s.ScheduleID); // in a day cell: a dialog
            else setExpandedId(expandedId === s.ScheduleID ? null : s.ScheduleID); // already inside the day dialog, which scrolls: inline
          }}
        >
          {/* Three spans so a narrow day cell can show just the time (schedule.css): the mark, the time, and the rest. The text is the same string chipText builds. */}
          <span className="u2-chip__m">{mark ? `${mark} ` : ""}</span>
          <span className="u2-chip__t">{s.Time}</span>
          <span className="u2-chip__r">{label.slice((mark ? mark.length + 1 : 0) + s.Time.length)}</span>
        </button>
        {!truncate && expandedId === s.ScheduleID && clickable && (
          <div className="u2-chip__panel" onClick={(e) => e.stopPropagation()}>
            {panelBody(s)}
          </div>
        )}
      </div>
    );
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = new Date(year, month, 1).getDay();
  const cells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const todayStr = fmt(today.getFullYear(), today.getMonth(), today.getDate());
  const go = (delta: number) => {
    setExpandedId(null);
    setPanelId(null);
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const nav = (
      <div className="u2-cal__nav">
        <span className="u2-rowactions">
          <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => go(-1)}>‹</Button>
          <Button size="sm" variant="ghost" onClick={() => { setExpandedId(null); setPanelId(null); setYear(today.getFullYear()); setMonth(today.getMonth()); }}>Today</Button>
          <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => go(1)}>›</Button>
        </span>
        <h3 className="u2-cal__title" aria-live="polite">{MONTH_LABELS[month]} {year}</h3>
      </div>
  );

  return (
    <div className="u2-cal">
      {navInto === undefined ? nav : navInto ? createPortal(nav, navInto) : null}
      {colorByGroup && (
        <div className="u2-cal__legend">
          {Object.entries(GROUP_COLORS as Record<string, string>).map(([g, c]) => (
            <span key={g}>
              <i style={{ background: c }} /> {g}
            </span>
          ))}
        </div>
      )}
      <div className="u2-cal__grid u2-cal__dow" aria-hidden="true">
        {DAY_LABELS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="u2-cal__grid">
        {Array.from({ length: cells }, (_, i) => {
          const day = i - startOffset + 1;
          const inMonth = day >= 1 && day <= daysInMonth;
          const date = inMonth ? fmt(year, month, day) : "";
          const sessions = inMonth ? byDate.get(date) ?? [] : [];
          const extra = sessions.length - VISIBLE_PER_CELL;
          return (
            <div key={i} className={`u2-cal__cell${inMonth ? "" : " u2-cal__cell--out"}${date === todayStr ? " u2-cal__cell--today" : ""}`} onClick={() => inMonth && sessions.length > 0 && setDayOpen(date)}>
              <div className="u2-cal__day">{inMonth ? day : ""}</div>
              {(extra > 0 ? sessions.slice(0, VISIBLE_PER_CELL) : sessions).map((s) => chip(s, true))}
              {extra > 0 && (
                <button type="button" className="u2-chip u2-chip--info" onClick={(e) => { e.stopPropagation(); setDayOpen(date); }}>
                  +{extra} more
                </button>
              )}
            </div>
          );
        })}
      </div>

      <Dialog.Root open={!!panelItem} onOpenChange={(o) => !o && setPanelId(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="u2-portal u2-dialog__overlay" />
          <DialogContent className="u2-portal u2-dialog" aria-describedby={undefined} style={{ maxHeight: "80vh", overflowY: "auto" }}>
            {panelItem && (
              <>
                <Dialog.Title className="u2-dialog__title">{panelItem.ServiceName} · {panelItem.Date} · {panelItem.Time}</Dialog.Title>
                {panelBody(panelItem)}
                <div className="u2-dialog__actions">
                  {/* TKT-0443: each person has their own whiteboard for this class session; the page opens it, or makes it the first time */}
                  <div className={recordingSoon ? "u2-dialog__trio" : "u2-dialog__pass"}>
                    {reminderBody && <Button variant="secondary" onClick={() => void copyReminder([panelItem], panelItem.Date)}>Copy reminder</Button>}
                    <LinkButton variant="secondary" href={`/whiteboard.html?${new URLSearchParams({ session: panelItem.ScheduleID, title: `${panelItem.ServiceName} ${panelItem.Date}` })}`}>{recordingSoon ? "Whiteboard" : "Open whiteboard"}</LinkButton>
                    {recordingSoon && (
                      <Button variant="secondary" disabled disabledReason="Recordings are coming soon.">
                        <span className="u2-dialog__soon"><small>Coming soon</small> Recording</span>
                      </Button>
                    )}
                  </div>
                  <Dialog.Close asChild>
                    <Button variant="ghost">Close</Button>
                  </Dialog.Close>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={!!dayOpen} onOpenChange={(o) => !o && setDayOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="u2-portal u2-dialog__overlay" />
          <DialogContent className="u2-portal u2-dialog" aria-describedby={undefined} style={{ maxHeight: "80vh", overflowY: "auto" }}>
            <Dialog.Title className="u2-dialog__title">{dayOpen}</Dialog.Title>
            <div className="u2-rows">{(dayOpen ? byDate.get(dayOpen) ?? [] : []).map((s) => chip(s, false))}</div>
            <div className="u2-dialog__actions">
              {reminderBody && dayOpen && <Button variant="secondary" onClick={() => void copyReminder(byDate.get(dayOpen) ?? [], dayOpen)}>Copy reminder</Button>}
              <Dialog.Close asChild>
                <Button variant="ghost">Close</Button>
              </Dialog.Close>
            </div>
          </DialogContent>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
