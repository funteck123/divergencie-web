import { api, fault, limited, respond, sessionOf } from "@/lib/whiteboard/wbShareRoutes";

// TKT-0533: a picture, video, audio or PDF of a shared board, only when that board refers to it.
export async function GET(req) {
  const slow = limited(req); if (slow) return slow;
  const q = new URL(req.url).searchParams;
  try { return respond(await api.asset({ token: q.get("token") || "", session: sessionOf(req), id: q.get("id") || "" })); } catch (e) { return fault(e); }
}
