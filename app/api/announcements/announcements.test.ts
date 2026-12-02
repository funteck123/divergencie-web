import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// TKT-0439: who may read, send, mark and remove announcements. The store and database are faked in memory.
const who: { session: { userId: string; userType: string; impersonatorUserId?: string } | null } = { session: null };
vi.mock("@/lib/authz", () => {
  const unauth = () => ({ session: null, error: Response.json({ error: "Not authenticated." }, { status: 401 }) });
  return {
    requireSession: () => (who.session ? { session: who.session, error: null } : unauth()),
    requireManagement: () => (!who.session ? unauth() : who.session.userType !== "Management" ? { session: null, error: Response.json({ error: "Management only." }, { status: 403 }) } : { session: who.session, error: null }),
  };
});
const store = { list: [] as any[], reads: {} as Record<string, string[]> };
vi.mock("@/lib/mcqConfig", () => ({
  getAnnouncements: async () => store.list,
  setAnnouncements: async (l: any[]) => { store.list = l; },
  getAnnouncementReads: async (u: string) => store.reads[u] ?? [],
  setAnnouncementReads: async (u: string, ids: string[]) => { store.reads[u] = ids; },
}));
vi.mock("@/lib/db", () => ({ readDB: async () => ({ users: [{ UserID: "STU-1", UserType: "Student", Batch: "B14" }, { UserID: "STU-2", UserType: "Student", Batch: "B8" }], enrollments: [] }) }));
vi.mock("@/lib/logging", () => ({ logAudit: async () => {} }));

const json = (method: string, body: unknown) => new Request("http://x/api/announcements", { method, body: JSON.stringify(body) });
const ICT = { title: "ICT B14 weekend classes move", whatChanged: "One hour later.", from: "21:30 IST", to: "22:30 IST", firstDate: "Sat 28 Nov 2026", audience: { kind: "batches", values: ["B14"] } };

beforeEach(() => { store.list = []; store.reads = {}; who.session = null; });
afterEach(() => vi.restoreAllMocks());

describe("/api/announcements", () => {
  it("needs a session for every method", async () => {
    const r = await import("./route");
    expect((await r.GET(new Request("http://x"))).status).toBe(401);
    expect((await r.POST(json("POST", ICT))).status).toBe(401);
    expect((await r.PATCH(json("PATCH", { ids: "all" }))).status).toBe(401);
    expect((await r.DELETE(json("DELETE", { announcementId: "ANN-0001" }))).status).toBe(401);
  });
  it("only Management may send or remove", async () => {
    const r = await import("./route");
    who.session = { userId: "STU-1", userType: "Student" };
    expect((await r.POST(json("POST", ICT))).status).toBe(403);
    expect((await r.DELETE(json("DELETE", { announcementId: "ANN-0001" }))).status).toBe(403);
    expect(store.list).toHaveLength(0);
  });
  it("a bad announcement is a 400 with a readable message", async () => {
    const r = await import("./route");
    who.session = { userId: "MGT-1", userType: "Management" };
    const res = await r.POST(json("POST", { title: "", whatChanged: "x" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/title/i);
  });
  it("sends in the fixed format; the audience sees it, others do not; unread until marked", async () => {
    const r = await import("./route");
    who.session = { userId: "MGT-1", userType: "Management" };
    const sent = await (await r.POST(json("POST", ICT))).json();
    expect(sent.announcement.AnnouncementID).toBe("ANN-0001");
    expect(sent.announcement.Body).toMatch(/^Dear batch B14,[\s\S]*Who is affected: batch B14[\s\S]*Regards,\nDivergenCIE$/);
    who.session = { userId: "STU-2", userType: "Student" };
    expect((await (await r.GET(new Request("http://x"))).json()).announcements).toHaveLength(0);
    who.session = { userId: "STU-1", userType: "Student" };
    expect((await (await r.GET(new Request("http://x"))).json()).announcements[0].unread).toBe(true);
    expect((await (await r.PATCH(json("PATCH", { ids: ["ANN-0001"] }))).json()).read).toBe(1);
    expect((await (await r.GET(new Request("http://x"))).json()).announcements[0].unread).toBe(false);
  });
  it("a person cannot mark an announcement that was not sent to them", async () => {
    const r = await import("./route");
    who.session = { userId: "MGT-1", userType: "Management" };
    await r.POST(json("POST", ICT));
    who.session = { userId: "STU-2", userType: "Student" };
    expect((await (await r.PATCH(json("PATCH", { ids: ["ANN-0001"] }))).json()).read).toBe(0);
    expect((await r.PATCH(json("PATCH", { ids: 5 }))).status).toBe(400);
  });
  it("Management viewing as a student does not mark that student's announcements read", async () => {
    const r = await import("./route");
    who.session = { userId: "MGT-1", userType: "Management" };
    await r.POST(json("POST", ICT));
    who.session = { userId: "STU-1", userType: "Student", impersonatorUserId: "MGT-1" };
    expect((await (await r.PATCH(json("PATCH", { ids: "all" }))).json()).ignored).toBe(true);
    expect(store.reads["STU-1"]).toBeUndefined();
  });
  it("Management sees every announcement; remove works and a second remove is a 400", async () => {
    const r = await import("./route");
    who.session = { userId: "MGT-1", userType: "Management" };
    await r.POST(json("POST", ICT));
    expect((await (await r.GET(new Request("http://x"))).json()).announcements).toHaveLength(1);
    expect((await r.DELETE(json("DELETE", { announcementId: "ANN-0001" }))).status).toBe(200);
    expect((await r.DELETE(json("DELETE", { announcementId: "ANN-0001" }))).status).toBe(400);
  });
});
