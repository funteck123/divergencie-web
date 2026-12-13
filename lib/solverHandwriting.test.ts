import { describe, expect, it, vi } from "vitest";
import { readHandwriting, saveHandwriting } from "./solverHandwriting.js";
import { ownsHandwritingPath, safePart } from "./solverHandwritingPaths.mjs";

const png = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString("base64")}`;
const student = { userId: "STU-0001", userType: "Student" };
const store = () => {
  const upload = vi.fn(async () => ({ error: null }));
  const download = vi.fn(async () => ({ data: new Blob([new Uint8Array([1, 2])]), error: null }));
  return { upload, download, get: () => ({ upload, download }) };
};
const body = { image: png, paperId: "bio/paper 1", questionNumber: "2", attemptId: "a-1" };

describe("saveHandwriting", () => {
  it("builds the path from the signed-in account, whatever account the browser names", async () => {
    const s = store();
    const r = await saveHandwriting(student, { ...body, accountId: "STU-0002" }, s.get);
    expect(r.status).toBe(200);
    expect(r.body.path).toMatch(/^STU-0001\/a-1\/bio-paper-1__2__[0-9a-f]{12}\.png$/);
    expect(ownsHandwritingPath("STU-0001", r.body.path)).toBe(true);
  });
  it("lets Management save for another account", async () => {
    const r = await saveHandwriting({ userId: "MGT-1", userType: "Management" }, { ...body, accountId: "STU-0002" }, store().get);
    expect(r.body.path?.startsWith("STU-0002/")).toBe(true);
  });
  it("refuses anything that is not a PNG, and uploads nothing", async () => {
    const s = store();
    const r = await saveHandwriting(student, { ...body, image: "data:image/png;base64,aGVsbG8=" }, s.get);
    expect(r.status).toBe(400);
    expect(s.upload).not.toHaveBeenCalled();
  });
});

describe("readHandwriting", () => {
  const path = "STU-0001/a-1/p__1__abc.png";
  it.each([[student, 200], [{ userId: "TCH-1", userType: "Teacher" }, 200], [{ userId: "MGT-1", userType: "Management" }, 200], [{ userId: "STU-0002", userType: "Student" }, 403], [{ userId: "PAR-1", userType: "Parent" }, 200], [{ userId: "PAR-2", userType: "Parent" }, 403]])("%o gets %i", async (session, status) => {
    expect((await readHandwriting(session, path, store().get, async () => [{ UserID: "PAR-1", StudentIDs: ["STU-0001"] }])).status).toBe(status);
  });
  it.each(["", "STU-0001/../x.png", "STU-0001/a/b/c.png", "STU-0001/a/x.txt", "../a/x.png"])("refuses the path %j even for Management", async (p) => {
    const s = store();
    expect((await readHandwriting({ userId: "MGT-1", userType: "Management" }, p, s.get)).status).toBe(403);
    expect(s.download).not.toHaveBeenCalled();
  });
  it("never lets a part be . or ..", () => expect([safePart(".."), safePart("."), safePart("a/../b")]).toEqual(["-", "-", "a-..-b"]));
});
