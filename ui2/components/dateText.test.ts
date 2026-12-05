import { describe, expect, it } from "vitest";
import { dateProblem, isoToText, textToIso, typing } from "./dateText";

describe("dd/mm/yyyy text", () => {
  it("converts both ways", () => {
    expect(isoToText("2026-12-05")).toBe("05/12/2026");
    expect(textToIso("05/12/2026")).toBe("2026-12-05");
    expect(isoToText("")).toBe("");
    expect(isoToText("2026-02-31")).toBe("");
  });
  it("rejects dates that are not real", () => {
    expect(textToIso("31/02/2026")).toBe("");
    expect(textToIso("29/02/2028")).toBe("2028-02-29");
    expect(textToIso("29/02/2027")).toBe("");
    expect(textToIso("12/13/2026")).toBe("");
    expect(textToIso("5/12/2026")).toBe("");
  });
  it("puts the slashes in while typing", () => {
    expect(typing("0", "")).toBe("0");
    expect(typing("051", "05")).toBe("05/1");
    expect(typing("05122026", "05/12/202")).toBe("05/12/2026");
    expect(typing("05/12/20267", "05/12/2026")).toBe("05/12/2026");
    expect(typing("a5", "")).toBe("5");
  });
  it("backspace over a slash removes the digit before it", () => {
    expect(typing("051", "05/1")).toBe("05"); // the slash was deleted
    expect(typing("05/", "05/1")).toBe("05"); // the digit after it was deleted
  });
  it("reports a problem only for non-empty bad text", () => {
    expect(dateProblem("")).toBe("");
    expect(dateProblem("05/12")).toMatch(/dd\/mm\/yyyy/);
    expect(dateProblem("31/02/2026")).toMatch(/real/);
    expect(dateProblem("01/01/2026", "2026-12-05")).toBe("Not before 05/12/2026.");
    expect(dateProblem("05/12/2026", "2026-12-05")).toBe("");
  });
});
