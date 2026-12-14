import { describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/passwords";

const asked: string[][] = [];
const PASSWORD = "Right-Pass-123";
vi.mock("@/lib/db", () => ({
  readCollections: async (names: string[]) => {
    asked.push(names);
    return { users: [{ UserID: "STU-1", UserType: "Student", Name: "Sample" }], credentials: [{ UserID: "STU-1", Username: "sam", Password: hashPassword(PASSWORD) }, { UserID: "GONE", Username: "ghost", Password: hashPassword(PASSWORD) }] };
  },
}));
process.env.SESSION_SECRET ||= "test-secret";
const { POST } = await import("./route.js");
const signIn = async (username: string, password: string) => {
  const res = await POST(new Request("http://localhost/api/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": username }, body: JSON.stringify({ username, password }) }));
  return { status: res.status, cookie: res.headers.get("set-cookie") || "" };
};

describe("sign-in", () => {
  it("the right password signs in, with a session cookie", async () => {
    const r = await signIn("sam", PASSWORD);
    expect(r.status).toBe(200);
    expect(r.cookie).toContain("dcp1_session=");
    expect(asked[0]).toEqual(["users", "credentials"]);
  });
  it("refuses a wrong password and an unknown username the same way, with no cookie", async () => {
    for (const r of [await signIn("sam", "nope"), await signIn("nobody", PASSWORD)]) expect([r.status, r.cookie]).toEqual([401, ""]);
  });
  it("says so when the login has no account behind it", async () => expect((await signIn("ghost", PASSWORD)).status).toBe(404));
});
