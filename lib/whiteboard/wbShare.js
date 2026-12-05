import crypto from "crypto";
import { WB_ASSET_ID, WB_ID } from "./wbRules.js";

// TKT-0533: share links for DC Whiteboard boards, like Google Drive's "General access". The pure rules live here, apart from storage and routes, so every permission is tested without a database.
//   access "signed-in": any signed-in DivergenCIE account.  access "anyone": anyone with the link, no login.  Restricted = no share record at all (the default).
//   role "view": read only.  role "edit": read and write that one board.

export const SHARE_ACCESS = ["signed-in", "anyone"];
export const SHARE_ROLES = ["view", "edit"];
export const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** 24 random bytes from the system generator, as 32 URL-safe characters. */
export const newToken = () => crypto.randomBytes(24).toString("base64url");

/** Constant-time comparison (both sides hashed first, so the length of the secret is not leaked either). */
export function sameToken(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export const makeShare = ({ owner, boardId, access, role, token = newToken(), createdAt = Date.now() }) => ({ token, owner, boardId, access, role, createdAt });

/** The one setting a body may carry: a known access and a known role, a valid board id. Returns the clean values or null. */
export function parseSetting(body) {
  if (!body || typeof body !== "object") return null;
  const { boardId, access, role } = body;
  if (typeof boardId !== "string" || !WB_ID.test(boardId) || !SHARE_ACCESS.includes(access) || !SHARE_ROLES.includes(role)) return null;
  return { boardId, access, role };
}

/**
 * May this caller read the shared board? `session` is the signed-in session or null.
 * 200-like { ok: true }; 401 when the link needs a login and there is none (the page sends the person to log in and back); 404 when there is no such link (revoked or never made).
 */
export function decideRead(share, session) {
  if (!share) return { ok: false, status: 404 };
  if (share.access === "anyone") return { ok: true };
  if (share.access === "signed-in") return session && session.userId ? { ok: true } : { ok: false, status: 401 };
  return { ok: false, status: 404 };
}

/** May this caller write? Only when they may read AND the link's role is edit. A view link answers 403 whatever the caller sends. */
export function decideWrite(share, session) {
  const r = decideRead(share, session);
  if (!r.ok) return r;
  return share.role === "edit" ? { ok: true } : { ok: false, status: 403 };
}

/** Every asset id a board refers to (pictures, video, audio, PDF links), found anywhere in its JSON. A shared link serves these and nothing else of the owner's. */
export function assetsOf(board) {
  const text = JSON.stringify(board ?? {});
  const found = new Set();
  for (const m of text.matchAll(/[0-9a-f]{64}\.(?:png|jpg|jpeg|webp|gif|svg|mp4|webm|mov|m4v|ogg|mp3|wav|pdf)/g)) if (WB_ASSET_ID.test(m[0])) found.add(m[0]);
  return found;
}

export const sharePath = (token) => `s/${token}.json`;
export const ownerSharePath = (owner, boardId) => `u/${owner}/shares/${boardId}.json`;
