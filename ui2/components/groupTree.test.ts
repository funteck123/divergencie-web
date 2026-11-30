import { describe, expect, it } from "vitest";
import { groupLevels, groupTree } from "./tableTools";

describe("nested grouping (TKT-0480)", () => {
  const rows = [{ t: "Teacher", n: "Ali" }, { t: "Student", n: "Zed" }, { t: "Student", n: "Amy" }, { t: "Student", n: "Amy" }];
  it("keeps at most three different levels", () => expect(groupLevels("a,b,a,c,d")).toEqual(["a", "b", "c"]));
  it("splits each group again by the next column", () => {
    const tree = groupTree(rows, [(r) => r.t, (r) => r.n]);
    expect(tree.map((g) => [g.key, g.rows.length, g.children!.map((c) => [c.key, c.rows.length, c.level])])).toEqual([["Student", 3, [["Amy", 2, 1], ["Zed", 1, 1]]], ["Teacher", 1, [["Ali", 1, 1]]]]);
    expect(new Set(tree.flatMap((g) => [g.path, ...g.children!.map((c) => c.path)])).size).toBe(5);
  });
});
