import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { session: { userId: string; userType: string } | null; manager: boolean; store: Record<string, unknown>; index: unknown[] } = { session: { userId: "STU-1", userType: "Student" }, manager: false, store: {}, index: [] };
vi.mock("@/lib/authz", () => ({
  requireSession: () => (state.session ? { session: state.session, error: null } : { session: null, error: new Response(JSON.stringify({ error: "no" }), { status: 401 }) }),
  requireManagement: () => (state.manager ? { session: { userId: "MGT-1", userType: "Management" }, error: null } : { session: null, error: new Response(JSON.stringify({ error: "no" }), { status: 403 }) }),
}));
vi.mock("@/lib/whiteboard/wbStore", () => ({
  NOTES_USER: "dcnotes",
  getBoard: async (_u: string, id: string) => state.store[id] ?? null,
  saveBoard: async (_u: string, id: string, b: unknown) => { state.store[id] = b; return { status: 200 }; },
  putAsset: async (_u: string, ext: string, bytes: Buffer) => `${"a".repeat(64)}.${ext}-${bytes.length}`,
  readNotesIndex: async () => state.index,
  writeNotesIndex: async (l: unknown[]) => { state.index = l; },
}));
const { GET, POST } = await import("./route.js");
const req = (url: string, init?: RequestInit) => new Request(`https://x${url}`, init);
const board = { id: "n1", name: "A note", objs: [{ id: "o1", t: "img", pg: "p1" }], pages: [{ id: "p1", name: "Page 1" }, { id: "p2", name: "Page 2" }] };

beforeEach(() => { state.session = { userId: "STU-1", userType: "Student" }; state.manager = false; state.store = {}; state.index = []; });

describe("DC Notes route", () => {
  it("lists the notes for a student and opens one as a board", async () => {
    state.manager = true;
    const made = await POST(req("/api/dcnotes", { method: "POST", body: JSON.stringify({ title: "A note", subject: "Chemistry", board }) }));
    expect(made.status).toBe(200);
    expect((await made.json()).pages).toBe(2);
    state.manager = false;
    expect((await (await GET(req("/api/dcnotes"))).json()).notes).toEqual([expect.objectContaining({ id: "n1", title: "A note", subject: "Chemistry", pages: 2 })]);
    expect((await (await GET(req("/api/dcnotes?id=n1"))).json()).id).toBe("n1");
  });
  it("refuses accounts that only booked a trial or interview, and unknown notes", async () => {
    state.session = { userId: "TRL-1", userType: "TrialAcc" };
    expect((await GET(req("/api/dcnotes"))).status).toBe(403);
    state.session = { userId: "STU-1", userType: "Student" };
    expect((await GET(req("/api/dcnotes?id=nope"))).status).toBe(404);
    expect((await GET(req("/api/dcnotes?id=../x"))).status).toBe(400);
  });
  it("only Management stores pictures and notes", async () => {
    expect((await POST(req("/api/dcnotes?asset=1&ext=jpg", { method: "POST", body: "abc" }))).status).toBe(403);
    state.manager = true;
    expect((await (await POST(req("/api/dcnotes?asset=1&ext=jpg", { method: "POST", body: "abc" }))).json()).id).toMatch(/\.jpg-3$/);
    expect((await POST(req("/api/dcnotes?asset=1&ext=exe", { method: "POST", body: "abc" }))).status).toBe(400);
    expect((await POST(req("/api/dcnotes", { method: "POST", body: JSON.stringify({ title: "", board }) }))).status).toBe(400);
  });
});
