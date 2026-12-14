import { describe, expect, it } from "vitest";
import { PRACTICAL_NOTES, componentOf } from "./noteComponents";

describe("note components (TKT-0593)", () => {
  it("lists the 24 notes read as practical paper notes, each ATP or Practical", () => {
    expect(Object.keys(PRACTICAL_NOTES)).toHaveLength(24);
    expect(new Set(Object.values(PRACTICAL_NOTES))).toEqual(new Set(["ATP", "Practical"]));
  });
  it("a listed note shows its component; any other note shows Theory / MCQ", () => {
    const [id, label] = Object.entries(PRACTICAL_NOTES)[0]!;
    expect(componentOf({ id })).toBe(label);
    expect(componentOf({ id: "not-in-the-list" })).toBe("Theory / MCQ");
  });
});
