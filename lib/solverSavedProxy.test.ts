import { describe, expect, it, vi } from "vitest";

// TKT-0546: while the PC service is down the picker keeps the whole last list (topical worksheets and chapters included), not only the saved papers.
const state = { full: null as unknown, index: { papers: { A: { board: "A Levels", subject: "Computer Science", component: "Paper 1", title: "saved", qpId: "A" } }, library: { "A Levels": { "Computer Science": { "Paper 1": [{ qpId: "A", title: "saved", cached: true }] } } } } as unknown };
vi.mock("./solverCache.js", () => ({ loadCacheIndex: async () => state.index, loadCachedPaper: async () => null, loadFullLibrary: async () => state.full, saveFullLibrary: async () => true }));

const copies = async () => (await import("./solverSavedProxy.js")).savedCopies({ enrolledSubjectKeys: async () => new Map(), filterLibraryByEnrollment: (l: unknown) => l, subjectMatchKey: () => "" });
type Lib = Record<string, Record<string, Record<string, { qpId: string; cached?: boolean }[]>>>;

describe("saved library during an outage", () => {
  it("returns the last full list, marking the papers that have a saved copy", async () => {
    state.full = { "A Levels": { "Computer Science": { "Paper 1": [{ qpId: "A", title: "saved" }, { qpId: "B", title: "Ch3 Hardware (theory)" }] } } };
    const lib = (await (await copies()).library({ userType: "Management" })) as unknown as Lib;
    const papers = lib["A Levels"]["Computer Science"]["Paper 1"];
    expect(papers.map((p) => p.qpId)).toEqual(["A", "B"]);
    expect(papers[0].cached).toBe(true);
    expect(papers[1].cached).toBeUndefined();
  });
  it("falls back to the saved papers when no full list was kept yet", async () => {
    state.full = null;
    const lib = (await (await copies()).library({ userType: "Management" })) as unknown as Lib;
    expect(JSON.stringify(lib)).toContain('"A"');
    expect(JSON.stringify(lib)).not.toContain('"B"');
  });
});
