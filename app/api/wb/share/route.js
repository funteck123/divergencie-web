import { api, fault, respond, sessionOf } from "@/lib/whiteboard/wbShareRoutes";

// TKT-0533: the OWNER of a board makes, reads, changes and revokes its share link. Everything is keyed on the signed-in person's own id: nobody can touch another person's board here.
export async function GET(req) {
  try { return respond(await api.status({ session: sessionOf(req), boardId: new URL(req.url).searchParams.get("boardId") || "" })); } catch (e) { return fault(e); }
}
export async function POST(req) {
  let body = null;
  try { body = JSON.parse(await req.text()); } catch { /* parseSetting refuses it */ }
  try { return respond(await api.create({ session: sessionOf(req), body })); } catch (e) { return fault(e); }
}
export async function DELETE(req) {
  try { return respond(await api.revoke({ session: sessionOf(req), boardId: new URL(req.url).searchParams.get("boardId") || "" })); } catch (e) { return fault(e); }
}
