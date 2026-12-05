import { describe, expect, it } from "vitest";
import { docsFor, DOCS } from "./docs";

describe("docsFor", () => {
  it("Management reads every role", () => { expect(docsFor("Management").map((s) => s.role)).toEqual(Object.keys(DOCS)); });
  it("a student reads only the student section", () => { expect(docsFor("Student").map((s) => s.role)).toEqual(["Student"]); });
  it("a role with no section reads nothing", () => { expect(docsFor("Staff")).toEqual([]); });
});
