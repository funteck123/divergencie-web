import { NextResponse } from "next/server";
import { readCollections } from "@/lib/db";
import { getSession } from "@/lib/session";
import { checkShareRateLimit } from "@/lib/rateLimit";
import { createShareApi } from "./wbShareApi.js";
import { getAsset, getBoard, readJsonAt, removeAt, saveBoard, writeJsonAt } from "./wbStore.js";

// TKT-0533: the real storage and the response rules for the share routes. Every answer is no-store and noindex; no token is ever written to a log.
export const api = createShareApi({
  kv: { read: readJsonAt, write: writeJsonAt, remove: removeAt },
  boards: { load: getBoard, save: (owner, id, board) => saveBoard(owner, id, board, { force: false }) },
  assets: { load: getAsset },
  ownerName: async (userId) => {
    try { const u = ((await readCollections(["users"])).users ?? []).find((x) => x.UserID === userId); return String(u?.Name ?? "").split(" ")[0] || "a DivergenCIE user"; } catch { return "a DivergenCIE user"; }
  },
});

export const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
export const sessionOf = (req) => getSession(req) ?? null;
export const limited = (req) => checkShareRateLimit(req);

export function respond(r) {
  if (r.asset) return new NextResponse(r.asset.bytes, { headers: { ...HEADERS, "Content-Type": r.asset.type, "Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff" } });
  return NextResponse.json(r.body, { status: r.status, headers: HEADERS });
}
export const fault = (e) => NextResponse.json({ error: "Could not reach the whiteboard storage." }, { status: 503, headers: HEADERS });
