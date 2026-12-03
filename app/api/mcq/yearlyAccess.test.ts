import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetPaperLists, paperAsked } from "@/lib/solverYearlyAccess";

// TKT-0463: notes, yearly and solved papers are only listed and opened for the person's own courses.
const state = { session: { userId: "STU-1", userType: "Student" }, course: "AS Level" };
vi.mock("@/lib/authz", () => ({ requireSession: () => ({ session: state.session, error: null }) }));
vi.mock("@/lib/mcqConfig", () => ({ getMcqExtractionUrl: async () => "https://live.example" }));
vi.mock("@/lib/db", () => { const read = async () => ({ enrollments: [{ UserID: "STU-1", ServiceID: "SVC-1", StartDate: "2020-01-01" }], services: [{ ServiceID: "SVC-1", Course: state.course, SubjectName: "Computer Science" }] }); return { readDB: read, readCollections: read }; });
vi.mock("@/lib/solverCache", () => ({ loadCacheIndex: async () => null, loadCachedPaper: async () => null }));

const YEARLY = {
  "A Levels": { "Computer Science": { "ZNotes: AS Theory": [{ paperId: "cs_as" }], "ZNotes: A2 Theory": [{ paperId: "cs_a2" }], "Sample Response: Paper 4: Practical (A Level)": [{ paperId: "cs_sr4" }] } },
  IGCSE: { Physics: { "ZNotes: Theory": [{ paperId: "phys" }] } },
};
const SOLVED = { "A Levels": { Physics: { "Paper 5": [{ id: "solved_phys" }] } } };
const upstream = () => {
  const f = vi.fn(async (url: string) => {
    if (url.includes("/api/yearly-library")) return Response.json(YEARLY);
    if (url.includes("/api/solved-library")) return Response.json(SOLVED);
    if (url.includes("-pdf")) return new Response("%PDF-", { headers: { "content-type": "application/pdf" } });
    return Response.json({ questions: [] });
  });
  vi.stubGlobal("fetch", f);
  return f;
};
const mod = () => import("./[...path]/route.js");
const get = async (path: string, q = "") => (await mod()).GET(new Request(`https://x/api/mcq/${path}${q}`) as never, { params: Promise.resolve({ path: [path] }) });
const post = async (path: string, body: unknown) => (await mod()).POST(new Request(`https://x/api/mcq/${path}`, { method: "POST", body: JSON.stringify(body) }) as never, { params: Promise.resolve({ path: [path] }) });

afterEach(() => { vi.unstubAllGlobals(); forgetPaperLists(); state.session = { userId: "STU-1", userType: "Student" }; state.course = "AS Level"; });

describe("notes and yearly papers follow enrolment", () => {
  it("lists only the enrolled subject at the student's level", async () => {
    upstream();
    expect(await (await get("yearly-library")).json()).toEqual({ "A Levels": { "Computer Science": { "ZNotes: AS Theory": [{ paperId: "cs_as" }] } } });
    expect(await (await get("solved-library")).json()).toEqual({});
  });
  it("opens an enrolled paper and refuses the others, by every route", async () => {
    const f = upstream();
    expect((await get("yearly-pdf", "?paperId=cs_as")).status).toBe(200);
    for (const [path, q] of [["yearly-pdf", "?paperId=phys"], ["yearly-pdf", "?paperId=cs_a2&kind=qp"], ["yearly-pdf", "?paperId=cs_sr4"], ["yearly-audio", "?paperId=phys"], ["solved-pdf", "?id=solved_phys"]])
      expect((await get(path, q)).status, path + q).toBe(403);
    expect((await post("yearly-digitize", { paperId: "phys" })).status).toBe(403);
    expect(f.mock.calls.filter(([u]) => String(u).includes("paperId=phys"))).toHaveLength(0);
  });
  it("is not fooled by a repeated or missing id", async () => {
    upstream();
    expect((await get("yearly-pdf", "?paperId=cs_as&paperId=phys")).status).toBe(400);
    expect((await get("yearly-pdf")).status).toBe(400);
    expect(paperAsked("yearly-digitize", "", "not json")).toEqual({ list: "yearly-library", id: null });
  });
  it("checks addresses that only start like a file route", () => {
    expect(paperAsked("yearly-pdfX", "?paperId=phys")).toEqual({ list: "yearly-library", id: "phys" });
    expect(paperAsked("solved-pdf/extra", "?id=s")).toEqual({ list: "solved-library", id: "s" });
    expect(paperAsked("yearly-library", "")).toBeNull();
  });
  it("leaves Management unrestricted", async () => {
    upstream();
    state.session = { userId: "MGT-1", userType: "Management" };
    expect(await (await get("yearly-library")).json()).toEqual(YEARLY);
    expect((await get("yearly-pdf", "?paperId=phys")).status).toBe(200);
  });
  it("does not open a paper when the list cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect((await get("yearly-pdf", "?paperId=cs_as")).status).toBe(503);
  });
});
