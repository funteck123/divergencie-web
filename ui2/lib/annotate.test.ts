import { describe, expect, it } from "vitest";
import { lineWidthFor, toPicturePoint } from "./annotate";

describe("ticket picture drawing (TKT-0459)", () => {
  const shown = { left: 10, top: 20, width: 400, height: 200 };
  it("maps a screen position to picture pixels", () => {
    expect(toPicturePoint(210, 120, shown, 1280, 640)).toEqual({ x: 640, y: 320 });
  });
  it("keeps the point inside the picture", () => {
    expect(toPicturePoint(-50, 999, shown, 1280, 640)).toEqual({ x: 0, y: 640 });
  });
  it("draws thicker on a wider picture", () => {
    expect(lineWidthFor(400)).toBe(3);
    expect(lineWidthFor(1920)).toBe(6);
  });
});
