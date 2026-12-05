/**
 * TKT-0454: where attempts sit along the time axis. Pure time put attempts made minutes apart on top of each other, so on an axis of months
 * the line between them was a vertical stroke. Every distinct moment now gets room of its own: half of its place follows the real time, half
 * follows its order. Order is kept and the shape still reads as time, but neighbours are never closer than half of an even spacing.
 * Returns the position from 0 to 1 for a moment that is in `xs`.
 */
export function spreadScale(xs: readonly number[]): (x: number) => number {
  const u = [...new Set(xs)].sort((a, b) => a - b);
  if (u.length <= 1) return () => 0.5;
  const min = u[0] as number, span = (u[u.length - 1] as number) - min || 1;
  const rank = new Map(u.map((x, i) => [x, i]));
  return (x) => 0.5 * ((x - min) / span) + 0.5 * ((rank.get(x) ?? 0) / (u.length - 1));
}

/** Evenly spaced picks (up to `count`) from the distinct moments, first and last included, so axis labels sit where attempts are. */
export function pickTicks(xs: readonly number[], count: number): number[] {
  const u = [...new Set(xs)].sort((a, b) => a - b);
  if (u.length <= count) return u;
  return Array.from({ length: count }, (_, i) => u[Math.round((i * (u.length - 1)) / (count - 1))] as number);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; // fixed, so the label does not change with the browser's language
const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Same calendar day, to the day at local midnight: the step is a day, not 24 hours, so clock changes cannot skip or repeat a day. */
const nextDay = (ms: number) => { const d = new Date(ms); d.setDate(d.getDate() + 1); return d.getTime(); };

/**
 * TKT-0504 (owner, 5 Dec 2026): the score trend is drawn on a real calendar. Every day has the same width, and an attempt sits where its time of day puts it inside
 * its day (noon is the middle), so the hours are part of the position even though they are not labelled. A label stands on every other day (the odd days: 1, 3, 5, 7 ...).
 * Positions are in day units, 0 at the start of the first day and `total` at the end of the last day.
 */
export interface DaySlot { ms: number; start: number }
export function dayAxis(xs: readonly number[]): { days: DaySlot[]; total: number; at: (ms: number) => number } {
  if (xs.length === 0) return { days: [], total: 0, at: () => 0 };
  const first = dayStart(Math.min(...xs)), last = dayStart(Math.max(...xs));
  const days: DaySlot[] = [];
  for (let d = first; d <= last; d = nextDay(d)) days.push({ ms: d, start: days.length });
  const index = new Map(days.map((d) => [d.ms, d.start]));
  return {
    days, total: days.length,
    at: (ms) => {
      const k = dayStart(ms);
      return (index.get(k) ?? 0) + (ms - k) / (nextDay(k) - k);
    },
  };
}

/** The odd days of the month (1, 3, 5 ...) among `days`, each with its day number and the middle of its day; the first label of a month carries the month name too. */
export function oddDayLabels(days: readonly DaySlot[]): { at: number; label: string; month?: string; monthIndex: number }[] {
  const out: { at: number; label: string; month?: string; monthIndex: number }[] = [];
  let lastMonth = -1;
  for (const s of days) {
    const d = new Date(s.ms);
    if (d.getDate() % 2 !== 1) continue;
    const month = d.getMonth() !== lastMonth ? MONTHS[d.getMonth()] : undefined;
    lastMonth = d.getMonth();
    out.push({ at: s.start + 0.5, label: String(d.getDate()), monthIndex: d.getMonth(), ...(month ? { month } : {}) });
  }
  return out;
}
