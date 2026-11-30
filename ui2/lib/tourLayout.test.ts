import { describe, expect, it } from "vitest";
import { placeCard, ringFor } from "./tourLayout";

const view = { w: 1280, h: 800 };
const card = { w: 340, h: 200 };
const overlaps = (p: { top: number; left: number }, r: { x: number; y: number; w: number; h: number }) => p.left < r.x + r.w && p.left + card.w > r.x && p.top < r.y + r.h && p.top + card.h > r.y;

describe("tour note placement", () => {
  it("goes below, else above, and never covers the ring", () => {
    const top = { x: 100, y: 100, w: 400, h: 100 };
    const bottom = { x: 100, y: 650, w: 400, h: 100 };
    expect(placeCard({ ring: top, card, view }).top).toBeGreaterThan(200);
    expect(placeCard({ ring: bottom, card, view }).top).toBeLessThan(650);
    for (const r of [top, bottom]) expect(overlaps(placeCard({ ring: r, card, view }), r)).toBe(false);
  });
  it("stays on a small screen", () => {
    const small = { w: 360, h: 640 };
    const p = placeCard({ ring: { x: 300, y: 10, w: 50, h: 40 }, card: { w: 336, h: 220 }, view: small });
    expect(p.left).toBeGreaterThanOrEqual(12);
    expect(p.left + 336).toBeLessThanOrEqual(360 - 12);
    expect(p.top + 220).toBeLessThanOrEqual(640 - 12);
  });
  it("caps a tall ring and keeps it on screen", () => {
    const r = ringFor({ left: 0, top: 700, width: 2000, height: 900 }, view);
    expect(r.h).toBe(232);
    expect(r.y + r.h).toBeLessThanOrEqual(view.h);
    expect(r.x + r.w).toBeLessThanOrEqual(view.w);
  });
});
