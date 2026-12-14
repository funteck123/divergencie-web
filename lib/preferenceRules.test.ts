import { describe, expect, it } from "vitest";
import { cleanChanges, isPrefKey, mergePrefs } from "./preferenceRules.js";

describe("saved view choices", () => {
  it("only view choices are allowed as keys", () => {
    expect(["u2-default-view:schedule", "u2.groupDefault:Accounts", "u2-quiz-layout"].every(isPrefKey)).toBe(true);
    expect(["dcp1_user", "u2-default-view", "", 5, "x".repeat(200)].some((k) => isPrefKey(k as string))).toBe(false);
  });
  it("refuses a key that is not a view choice, a long value and an empty list", () => {
    expect(cleanChanges({ dcp1_user: "x" })).toHaveProperty("error");
    expect(cleanChanges({ "u2-quiz-layout": "x".repeat(300) })).toHaveProperty("error");
    expect(cleanChanges({})).toHaveProperty("error");
    expect(cleanChanges([1])).toHaveProperty("error");
    expect(cleanChanges({ "u2-quiz-layout": "page", "u2-default-view:services": null })).toEqual({ changes: { "u2-quiz-layout": "page", "u2-default-view:services": null } });
  });
  it("merges: a value sets, null or empty text removes, other choices stay, a stored key no longer allowed is dropped", () => {
    const now = { "u2-default-view:schedule": "weekly", "u2-quiz-layout": "one", stray: "x" };
    expect(mergePrefs(now, { "u2-default-view:schedule": null, "u2.groupDefault:Accounts": "type" })).toEqual({ "u2-quiz-layout": "one", "u2.groupDefault:Accounts": "type" });
    expect(mergePrefs(undefined, { "u2-quiz-layout": "" })).toEqual({});
  });
});
