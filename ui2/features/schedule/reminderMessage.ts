import { convertScheduleDateTime, normalizeTimezone } from "@/lib/timezones";
import type { ScheduleItem } from "@/ui2/queries/types";

/** TKT-0485: the one class reminder message, for any group (teacher, student, staff), written from the saved template. */
export const REMINDER_TEMPLATE_NAME = /class reminder/i;

const CLASS_LINE = /\[time\]/;

/** Class time in IST, the zone the template says it uses. */
export function istTime(s: Pick<ScheduleItem, "Date" | "Time" | "Timezone">): string {
  return convertScheduleDateTime(s.Date, s.Time, normalizeTimezone(s.Timezone), "Asia/Kolkata").time;
}

/**
 * Fill the template. The class lines of the template (the ones with [time]) are repeated once per session, taking each line's own picture in turn;
 * [student name] becomes "everyone" because one message goes to a whole group. For a day that is not today the heading says which day.
 */
export function reminderMessage(body: string, sessions: readonly ScheduleItem[], date: string, today: string): string {
  const lines = body.split("\n");
  const at = lines.map((l, i) => (CLASS_LINE.test(l) ? i : -1)).filter((i) => i >= 0);
  const made = sessions.map((s, i) => {
    const tpl = lines[at[i % Math.max(at.length, 1)] ?? 0] ?? "[time]: [subject] with [teacher]";
    return tpl.replace("[time]", istTime(s)).replace("[subject]", s.ServiceName).replace("[teacher]", s.Facilitator || "your teacher");
  });
  const out = at.length ? [...lines.slice(0, at[0]), ...made, ...lines.slice((at[at.length - 1] ?? 0) + 1)] : [...lines, ...made];
  const text = out.join("\n").replace(/\[student name\]/g, "everyone");
  return date === today ? text : text.replace(/Today's classes/i, `Classes on ${date}`);
}
