import { describe, expect, it } from "vitest";
import { edgeSpeed } from "./useEdgeScroll";

describe("edgeSpeed (TKT-0541)", () => {
  it("is 0 in the middle, negative near the left edge, positive near the right edge", () => {
    expect(edgeSpeed(500, 1000)).toBe(0);
    expect(edgeSpeed(10, 1000)).toBeLessThan(0);
    expect(edgeSpeed(990, 1000)).toBeGreaterThan(0);
  });
  it("is faster the nearer the edge", () => {
    expect(edgeSpeed(995, 1000)).toBeGreaterThan(edgeSpeed(940, 1000));
    expect(edgeSpeed(5, 1000)).toBeLessThan(edgeSpeed(60, 1000));
  });
  it("does nothing on a strip too narrow to have two zones", () => {
    expect(edgeSpeed(5, 100)).toBe(0);
  });
});
