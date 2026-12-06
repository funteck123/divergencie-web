import { describe, expect, it } from "vitest";
import { buildBarModel, niceScale } from "./mistakeBars";

describe("niceScale", () => {
  it("rounds up to a clean top with 4 or 5 steps", () => {
    expect(niceScale(11)).toEqual({ max: 12, ticks: [0, 3, 6, 9, 12] });
    expect(niceScale(12)).toEqual({ max: 12, ticks: [0, 3, 6, 9, 12] });
    expect(niceScale(13)).toEqual({ max: 15, ticks: [0, 3, 6, 9, 12, 15] });
    expect(niceScale(1)).toEqual({ max: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(0)).toEqual({ max: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(47)).toEqual({ max: 50, ticks: [0, 10, 20, 30, 40, 50] });
  });
  it("always holds the maximum and has 5 or 6 ticks", () => {
    for (let m = 1; m <= 400; m++) {
      const s = niceScale(m);
      expect(s.max).toBeGreaterThanOrEqual(m);
      expect([5, 6]).toContain(s.ticks.length);
      expect(s.ticks[s.ticks.length - 1]).toBe(s.max);
    }
  });
});

describe("buildBarModel", () => {
  const chart = { Physics: { "2 Forces": 11, "1 Motion": 8, "4 Energy": 5, "3 Waves": 2, "5 Thermal": 1 }, Chemistry: { "5 Energetics": 9, "7 Equilibria": 4, Empty: 0 }, Maths: {} };
  const m = buildBarModel(chart);
  it("ranks largest first, skips zero rows and empty subjects", () => {
    expect(m.cards.map((c) => c.subject)).toEqual(["Physics", "Chemistry"]);
    expect(m.cards[0]!.rows.map((r) => r.n)).toEqual([11, 8, 5, 2, 1]);
    expect(m.cards[1]!.rows.map((r) => r.chapter)).toEqual(["5 Energetics", "7 Equilibria"]);
    expect(m.cards[0]!.total).toBe(27);
  });
  it("uses one shared scale over all subjects", () => {
    expect(m.max).toBe(12);
    expect(m.ticks).toEqual([0, 3, 6, 9, 12]);
  });
  it("marks exactly the three largest bars of the whole page", () => {
    const top = m.cards.flatMap((c) => c.rows.filter((r) => r.top).map((r) => `${c.subject}:${r.n}`));
    expect(top.sort()).toEqual(["Chemistry:9", "Physics:11", "Physics:8"]);
  });
  it("breaks ties so there are still three", () => {
    const t = buildBarModel({ A: { x: 5, y: 5 }, B: { z: 5, w: 5 } });
    expect(t.cards.flatMap((c) => c.rows).filter((r) => r.top)).toHaveLength(3);
  });
});
