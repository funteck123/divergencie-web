import { api, fault, limited, respond, sessionOf } from "@/lib/whiteboard/wbShareRoutes";

// TKT-0533: open or edit a board through its share link. The link alone decides who the board is and who owns it; the request names neither.
export async function GET(req) {
  const slow = limited(req); if (slow) return slow;
  try { return respond(await api.read({ token: new URL(req.url).searchParams.get("token") || "", session: sessionOf(req) })); } catch (e) { return fault(e); }
}
export async function PUT(req) {
  const slow = limited(req); if (slow) return slow;
  try { return respond(await api.write({ token: new URL(req.url).searchParams.get("token") || "", session: sessionOf(req), text: await req.text() })); } catch (e) { return fault(e); }
}
