import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const apiList = vi.fn(async (_path: string) => [] as unknown[]);
vi.mock("./client", () => ({ apiList: (p: string) => apiList(p), apiFetch: vi.fn(async () => ({})), ApiError: class extends Error {} }));
import { prefetchFor, prefetchKinds } from "./prefetch";

describe("prefetch after login (TKT-0502)", () => {
  it("picks loads by account type", () => {
    expect(prefetchKinds("Student")).toEqual(["solver"]);
    expect(prefetchKinds("Management")).toEqual(["admin"]);
    expect(prefetchKinds("Teacher")).toEqual([]);
  });
  it("loads the Management tables once and not again while fresh", async () => {
    apiList.mockClear();
    const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
    prefetchFor(qc, { UserID: "M1", UserType: "Management" });
    await vi.waitFor(() => expect(qc.getQueryData(["enrollments"])).toBeDefined());
    expect(apiList.mock.calls.map((c) => c[0]).sort()).toEqual(["/api/enrollments", "/api/services", "/api/users"]);
    prefetchFor(qc, { UserID: "M1", UserType: "Management" });
    await Promise.resolve();
    expect(apiList).toHaveBeenCalledTimes(3);
  });
});
