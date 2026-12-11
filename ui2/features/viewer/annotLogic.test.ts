import { describe, expect, it } from "vitest";
import { docKey } from "./annotLogic";

describe("docKey (where the viewer's old marks were kept)", () => {
  it("is the same for the same file and differs between files", () => {
    expect(docKey("/api/a.pdf", "Notes")).toBe(docKey("/api/a.pdf", "Notes"));
    expect(docKey("/api/a.pdf", "Notes")).not.toBe(docKey("/api/b.pdf", "Notes"));
  });
  it("is a short fixed-length key", () => expect(docKey("/api/a.pdf", "Notes")).toMatch(/^u2pdfv-ann:[0-9a-f]{8}$/));
});
