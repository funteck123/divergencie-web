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
 * TKT-0504 (owner, 5 Dec 2026): the score trend is drawn on a real calendar, one slot per day, with a label on every other day (the odd days: 1, 3, 5, 7 ...).
 * An attempt sits in its own day's slot, and attempts made on the same day are spread inside that slot in time order, so two attempts minutes apart never make a vertical stroke.
 * A day with many attempts gets a wider slot (half a slot per attempt, at least one), so dots are never crowded. Positions are in slot units, 0 to `total`.
 */
export interface DaySlot { ms: number; start: number; width: number }
export function dayAxis(xs: readonly number[]): { days: DaySlot[]; total: number; at: (ms: number) => number } {
  if (xs.length === 0) return { days: [], total: 0, at: () => 0 };
  const perDay = new Map<number, number[]>();
  for (const x of new Set(xs)) { const k = dayStart(x); perDay.set(k, [...(perDay.get(k) ?? []), x]); }
  for (const list of perDay.values()) list.sort((a, b) => a - b);
  const first = dayStart(Math.min(...xs)), last = dayStart(Math.max(...xs));
  const days: DaySlot[] = [];
  let total = 0;
  for (let d = first; d <= last; d = nextDay(d)) { const width = Math.max(1, (perDay.get(d)?.length ?? 0) * 0.5); days.push({ ms: d, start: total, width }); total += width; }
  const slot = new Map(days.map((d) => [d.ms, d]));
  return {
    days, total,
    at: (ms) => {
      const k = dayStart(ms), list = perDay.get(k) ?? [ms], s = slot.get(k) ?? { start: 0, width: 1 };
      const rank = Math.max(0, list.indexOf(ms));
      return s.start + s.width * (0.05 + 0.9 * ((rank + 0.5) / list.length));
    },
  };
}

/** The odd days of the month (1, 3, 5 ...) among `days`, each with its day number and the middle of its slot; the first label of a month carries the month name too. */
export function oddDayLabels(days: readonly DaySlot[]): { at: number; label: string; month?: string }[] {
  const out: { at: number; label: string; month?: string }[] = [];
  let lastMonth = -1;
  for (const s of days) {
    const d = new Date(s.ms);
    if (d.getDate() % 2 !== 1) continue;
    const month = d.getMonth() !== lastMonth ? MONTHS[d.getMonth()] : undefined;
    lastMonth = d.getMonth();
    out.push({ at: s.start + s.width / 2, label: String(d.getDate()), ...(month ? { month } : {}) });
  }
  return out;
}
