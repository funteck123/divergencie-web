import { describe, it, expect } from "vitest";
import { thumbSpan } from "./ScrollIndicator";

describe("thumbSpan", () => {
  it("is not drawn when the content fits or the box is small", () => {
    expect(thumbSpan(0, 800, 800, 800)).toBeNull();
    expect(thumbSpan(10, 60, 500, 60)).toBeNull();
  });
  it("sizes the thumb by how much is visible and moves it to the end", () => {
    expect(thumbSpan(0, 500, 1000, 500)).toEqual({ size: 250, at: 0 });
    expect(thumbSpan(500, 500, 1000, 500)).toEqual({ size: 250, at: 250 });
  });
});
