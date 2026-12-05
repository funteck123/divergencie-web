import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { session: { userId: string; userType: string } | null; manager: boolean; store: Record<string, unknown>; index: unknown[] } = { session: { userId: "STU-1", userType: "Student" }, manager: false, store: {}, index: [] };
vi.mock("@/lib/authz", () => ({
  requireSession: () => (state.session ? { session: state.session, error: null } : { session: null, error: new Response(JSON.stringify({ error: "no" }), { status: 401 }) }),
  requireManagement: () => (state.manager ? { session: { userId: "MGT-1", userType: "Management" }, error: null } : { session: null, error: new Response(JSON.stringify({ error: "no" }), { status: 403 }) }),
}));
vi.mock("@/lib/db", () => ({ readCollections: async () => ({ enrollments: [{ UserID: "STU-1", ServiceID: "S-CHEM" }], services: [{ ServiceID: "S-CHEM", Course: "IGCSE", SubjectName: "Chemistry" }, { ServiceID: "S-BIO", Course: "IGCSE", SubjectName: "Biology" }] }) }));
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
    const made = await POST(req("/api/dcnotes", { method: "POST", body: JSON.stringify({ title: "A note", subject: "Chemistry", course: "IGCSE", subjectName: "Chemistry", board }) }));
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
  it("shows a student only the subjects they are enrolled in, and Management everything", async () => {
    state.manager = true;
    const mk = (id: string, course: string, subjectName: string) => POST(req("/api/dcnotes", { method: "POST", body: JSON.stringify({ title: id, subject: id, course, subjectName, board: { ...board, id } }) }));
    await mk("nchem", "IGCSE", "Chemistry"); await mk("nbio", "IGCSE", "Biology"); await mk("nhidden", "management", "");
    state.manager = false; // STU-1 is enrolled in Chemistry only
    const ids = async (url: string) => ((await (await GET(req(url))).json()).notes ?? []).map((n: { id: string }) => n.id);
    expect(await ids("/api/dcnotes")).toEqual(["nchem"]);
    expect((await GET(req("/api/dcnotes?id=nbio"))).status).toBe(404);   // another subject: not found, not forbidden
    expect((await GET(req("/api/dcnotes?id=nchem"))).status).toBe(200);
    state.session = { userId: "MGT-1", userType: "Management" };
    expect((await ids("/api/dcnotes")).sort()).toEqual(["nbio", "nchem", "nhidden"]);
  });
  it("sets the scope of items already listed", async () => {
    state.manager = true;
    state.index = [{ id: "nx", title: "x", subject: "x", pages: 1, updated: 1 }];
    const r = await POST(req("/api/dcnotes?scope=1", { method: "POST", body: JSON.stringify({ items: [{ id: "nx", course: "A-Level", subjectName: "Physics" }, { id: "nope", course: "IGCSE", subjectName: "Biology" }] }) }));
    expect((await r.json()).changed).toBe(1);
    expect((state.index[0] as { scope: string }).scope).toBe("a levels physics");
  });
  it("also returns the syllabus chapters of the subjects the viewer may see (TKT-0449)", async () => {
    const subjects = async () => [...new Set(((await (await GET(req("/api/dcnotes"))).json()).chapters ?? []).map((c: { subject: string }) => c.subject))];
    expect(await subjects()).toEqual(["IGCSE Chemistry 0620"]); // STU-1 is enrolled in Chemistry only
    const bio = ((await (await GET(req("/api/dcnotes"))).json()).chapters as { subject: string; chapter: string; title: string }[]).filter((c) => c.subject.includes("Chemistry"));
    expect(bio.length).toBeGreaterThan(5);
    expect(bio[0]).toMatchObject({ chapter: "1", scope: "igcse chemistry" });
    state.session = { userId: "MGT-1", userType: "Management" };
    const all = (await (await GET(req("/api/dcnotes"))).json()).chapters as { subject: string }[];
    expect(new Set(all.map((c) => c.subject)).size).toBeGreaterThan(30);
    expect((await (await GET(req("/api/dcnotes?id=nope"))).json()).chapters).toBeUndefined(); // one note: no chapter list
  });
});
