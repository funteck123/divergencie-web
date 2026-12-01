import { afterEach, describe, expect, it, vi } from "vitest";

// TKT-0475: both routes need a signed-in person; the QR comes from private storage and a missing picture is a clear 404, a storage fault a 503.
const auth = { ok: true };
vi.mock("@/lib/authz", () => ({ requireSession: () => (auth.ok ? { session: { userId: "STU-1" }, error: null } : { session: null, error: Response.json({ error: "Not signed in." }, { status: 401 }) }) }));
const qr = { value: Buffer.from("png-bytes") as Buffer | null, fail: false };
vi.mock("@/lib/paymentAssets", () => ({ readUpiQr: async () => { if (qr.fail) throw new Error("storage down"); return qr.value; } }));

afterEach(() => { auth.ok = true; qr.value = Buffer.from("png-bytes"); qr.fail = false; });

describe("GET /api/payment-methods", () => {
  it("needs a session", async () => {
    auth.ok = false;
    const { GET } = await import("./route");
    expect((await GET(new Request("http://x/api/payment-methods?currency=INR"))).status).toBe(401);
  });
  it("answers per currency and is never cached", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/payment-methods?currency=MYR"));
    const body = await res.json();
    expect(body.currency).toBe("MYR");
    expect(body.methods[0].kind).toBe("stripe");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});

describe("GET /api/payment-methods/qr", () => {
  it("needs a session", async () => {
    auth.ok = false;
    const { GET } = await import("./qr/route");
    expect((await GET(new Request("http://x"))).status).toBe(401);
  });
  it("serves the picture as a PNG, privately cached", async () => {
    const { GET } = await import("./qr/route");
    const res = await GET(new Request("http://x"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toContain("private");
  });
  it("404 when no picture was added, 503 on a storage fault", async () => {
    const { GET } = await import("./qr/route");
    qr.value = null;
    expect((await GET(new Request("http://x"))).status).toBe(404);
    qr.fail = true;
    expect((await GET(new Request("http://x"))).status).toBe(503);
  });
});
