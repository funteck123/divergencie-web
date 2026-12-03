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

const DAY_MS = 86_400_000;
/** TKT-0504: axis dates at least `gapDays` apart (the first and the last included when they fit), taken from the moments attempts were made, thinned evenly to `max`. */
export function pickDatedTicks(xs: readonly number[], gapDays: number, max: number): number[] {
  const u = [...new Set(xs)].sort((a, b) => a - b);
  const kept: number[] = [];
  for (const x of u) if (kept.length === 0 || x - (kept[kept.length - 1] as number) >= gapDays * DAY_MS) kept.push(x);
  const end = u[u.length - 1];
  if (end !== undefined && kept[kept.length - 1] !== end && end - (kept[kept.length - 1] as number) >= gapDays * DAY_MS) kept.push(end);
  if (kept.length <= max) return kept;
  return Array.from({ length: max }, (_, i) => kept[Math.round((i * (kept.length - 1)) / (max - 1))] as number);
}
