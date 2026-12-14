import { NextResponse } from "next/server";
import { readCollections } from "@/lib/db";
import { sessionCookieFor } from "@/lib/session";
import { verifyPassword } from "@/lib/passwords";
import { checkLoginRateLimit } from "@/lib/rateLimit";

export async function POST(req) {
  const { username, password } = await req.json();
  const trimmedUsername = (username || "").trim();

  // Red-team pass (2026-08-24): 8 rapid wrong-password attempts against a
  // real account all returned instant 401s with no throttle at all.
  const rateLimited = checkLoginRateLimit(req, trimmedUsername);
  if (rateLimited) return rateLimited;

  // Only the two tables a sign-in needs: reading the whole database took 30 seconds from a far machine (14 Dec 2026).
  const db = await readCollections(["users", "credentials"]);

  // Password is hashed (scrypt) now, not plaintext-compared -- see
  // lib/passwords.js. Username lookup first, then verify, so a
  // nonexistent-username case and a wrong-password case take the same
  // code path (both fall through to the same 401 below).
  const cred = db.credentials.find((c) => c.Username === trimmedUsername);
  if (!cred || !verifyPassword(password, cred.Password)) {
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }

  const user = db.users.find((u) => u.UserID === cred.UserID);
  if (!user) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }
  // A converted TrialAcc/InterviewAcc still logs in as itself — it's reused to
  // request Trials/Interviews for other Services later, not a one-time login.

  const res = NextResponse.json({ user });
  const cookie = sessionCookieFor(user);
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
