import { describe, expect, it, vi, beforeEach } from "vitest";

// TKT-0467: a person changes only their own watched list, only for recordings they may see, and never while an admin is viewing as them.
const state: { session: { userId: string; userType: string; impersonatorUserId?: string }; saved: unknown[] } = { session: { userId: "STU-1", userType: "Student" }, saved: [] };
vi.mock("@/lib/authz", () => ({ requireSession: () => ({ session: state.session, error: null }) }));
vi.mock("@/lib/db", () => ({ readDB: async () => ({ recordings: [{ RecordingID: "aaaaaaaaaaa", SubjectCode: "0625", Batch: "" }, { RecordingID: "bbbbbbbbbbb", SubjectCode: "0580", Batch: "" }], enrollments: [{ UserID: "STU-1", ServiceID: "S" }], services: [{ ServiceID: "S", Name: "Cambridge IGCSE 0625 Physics", SubjectCode: "0625" }] }) }));
vi.mock("@/lib/recordingProgress", () => ({ readProgress: async () => ({ aaaaaaaaaaa: "t" }), setWatched: async (u: string, id: string, w: boolean) => { state.saved.push([u, id, w]); return {}; } }));

const mod = () => import("./route.js");
const post = async (body: unknown) => (await mod()).POST(new Request("https://x/api/recordings/progress", { method: "POST", body: JSON.stringify(body) }) as never);

beforeEach(() => { state.session = { userId: "STU-1", userType: "Student" }; state.saved = []; });

describe("watched progress", () => {
  it("reads the signed-in person's list", async () => {
    const r = await (await mod()).GET(new Request("https://x") as never);
    expect(await r.json()).toEqual({ watched: { aaaaaaaaaaa: "t" } });
  });
  it("saves for the signed-in person only, whatever the body says", async () => {
    expect((await post({ id: "aaaaaaaaaaa", watched: true, userId: "STU-9" })).status).toBe(200);
    expect(state.saved).toEqual([["STU-1", "aaaaaaaaaaa", true]]);
  });
  it("refuses a recording outside the person's courses and a bad request", async () => {
    expect((await post({ id: "bbbbbbbbbbb", watched: true })).status).toBe(403);
    expect((await post({ id: "short", watched: true })).status).toBe(400);
    expect((await post({ id: "aaaaaaaaaaa" })).status).toBe(400);
    expect(state.saved).toEqual([]);
  });
  it("saves nothing while an admin views as the student", async () => {
    state.session = { userId: "STU-1", userType: "Student", impersonatorUserId: "MGT-1" };
    expect(await (await post({ id: "aaaaaaaaaaa", watched: true })).json()).toEqual({ saved: false, reason: "impersonating" });
    expect(state.saved).toEqual([]);
  });
});
