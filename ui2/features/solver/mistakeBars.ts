/** TKT-0505: pure helpers for the Mistakes page. One card per subject, chapters ranked, ALL cards on one shared 0..max scale. */

/** Steps that read cleanly on an axis. Counts are whole numbers, so only whole steps are listed. */
const STEPS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

/** The smallest clean top (4 or 5 equal steps) that holds `max`, with its tick values from 0. A max of 0 or less gives 0..4. */
export function niceScale(max: number): { max: number; ticks: number[] } {
  const m = Number.isFinite(max) && max > 0 ? max : 1;
  let best: { top: number; step: number; count: number } | null = null;
  for (const step of STEPS) {
    for (const count of [4, 5]) {
      const top = step * count;
      if (top < m) continue;
      if (!best || top < best.top || (top === best.top && count < best.count)) best = { top, step, count };
    }
  }
  const b = best ?? { top: Math.ceil(m / 4) * 4, step: Math.ceil(m / 4), count: 4 };
  return { max: b.top, ticks: Array.from({ length: b.count + 1 }, (_, i) => i * b.step) };
}

export interface BarRow { chapter: string; n: number; top: boolean }
export interface BarCard { subject: string; total: number; rows: BarRow[] }
export interface BarModel { cards: BarCard[]; max: number; ticks: number[] }

/**
 * Cards in the order the subjects come, rows largest first (ties by name). The scale comes from the biggest count over ALL subjects, so a bar means the same in every card.
 * The three largest bars of the whole page are flagged `top` (ties at the third place are broken by subject, then chapter, so exactly three).
 * Zero and negative counts are not rows; a subject without rows has no card.
 */
export function buildBarModel(chapters: Readonly<Record<string, Readonly<Record<string, number>>>>): BarModel {
  const cards: BarCard[] = [];
  const flat: { subject: string; chapter: string; n: number }[] = [];
  for (const [subject, byChapter] of Object.entries(chapters)) {
    const rows = Object.entries(byChapter).filter(([, n]) => n > 0).sort(([a, x], [b, y]) => (y - x) || a.localeCompare(b));
    if (!rows.length) continue;
    rows.forEach(([chapter, n]) => flat.push({ subject, chapter, n }));
    cards.push({ subject, total: rows.reduce((t, [, n]) => t + n, 0), rows: rows.map(([chapter, n]) => ({ chapter, n, top: false })) });
  }
  const topKeys = new Set([...flat].sort((a, b) => (b.n - a.n) || a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter)).slice(0, 3).map((d) => `${d.subject}\u0000${d.chapter}`));
  cards.forEach((c) => c.rows.forEach((r) => { r.top = topKeys.has(`${c.subject}\u0000${r.chapter}`); }));
  const { max, ticks } = niceScale(Math.max(0, ...flat.map((d) => d.n)));
  return { cards, max, ticks };
}
