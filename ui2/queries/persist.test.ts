import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { accountKey, clearCaches, restoreCache, saveCache } from "./persist";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};

describe("kept page data (TKT-0479)", () => {
  it("is kept per account and only for a signed-in one", () => {
    expect(accountKey({ getItem: () => JSON.stringify({ UserID: "STU-1" }) })).toBe("u2.q:STU-1");
    expect(accountKey({ getItem: () => null })).toBeNull();
  });
  it("comes back after a reload, but not when old, and not for large pictures", () => {
    const store = memory(); const a = new QueryClient();
    a.setQueryData(["users"], [1, 2]); a.setQueryData(["syllabus", "x"], { big: true });
    saveCache(a, store, "u2.q:A", 1000);
    const b = new QueryClient();
    expect(restoreCache(b, store, "u2.q:A", 2000)).toBe(true);
    expect(b.getQueryData(["users"])).toEqual([1, 2]);
    expect(b.getQueryData(["syllabus", "x"])).toBeUndefined();
    expect(restoreCache(new QueryClient(), store, "u2.q:A", 1000 + 31 * 60_000)).toBe(false);
    expect(restoreCache(new QueryClient(), store, "u2.q:B", 2000)).toBe(false);
  });
  it("is wiped on sign out", () => {
    const store = memory(); store.setItem("u2.q:A", "x"); store.setItem("other", "y");
    clearCaches(store);
    expect([store.getItem("u2.q:A"), store.getItem("other")]).toEqual([null, "y"]);
  });
});
