import { describe, expect, it } from "vitest";
import { infoGroups } from "./Cards";

describe("My Info blocks (TKT-0461)", () => {
  it("puts each detail in its block, in the block's order, and drops empty blocks", () => {
    const out = infoGroups([["Email", "e"], ["Name", "n"], ["Account ID", "id"], ["Course", "c"]]);
    expect(out.map((g) => g.name)).toEqual(["Account", "Study", "Contact"]);
    expect(out[0]!.rows.map(([k]) => k)).toEqual(["Account ID", "Name"]);
  });
  it("never loses a detail it does not know", () => {
    expect(infoGroups([["Something new", 1]])).toEqual([{ name: "Account", rows: [["Something new", 1]] }]);
  });
});
