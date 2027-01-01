import { NextResponse } from "next/server";
import { requireManagement, requireSession } from "@/lib/authz";
import { fileStore } from "@/lib/solverFiles";

// The guide videos, kept in the private dataset under guides/. Signed-in people only; the staff one is for Management.
const GUIDES = { payment: requireSession, "trial-message": requireManagement };

export async function GET(req, { params }) {
  const { name } = await params;
  const guard = Object.hasOwn(GUIDES, name) ? GUIDES[name] : null;
  if (!guard) return NextResponse.json({ error: "No such guide." }, { status: 404 });
  const { error } = guard(req);
  if (error) return error;
  const file = await fileStore.open(`guides/${name}.mp4`, req.headers.get("range"));
  if (!file) return NextResponse.json({ error: "The video store did not answer. Wait a minute and try again." }, { status: 503 });
  if (file.url) return new NextResponse(null, { status: 302, headers: { Location: file.url, "Cache-Control": "private, no-store" } });
  const headers = { "Content-Type": "video/mp4", "Cache-Control": "private, no-store" };
  for (const h of ["content-length", "content-range", "accept-ranges"]) if (file.res.headers.get(h)) headers[h] = file.res.headers.get(h);
  return new NextResponse(file.res.body, { status: file.res.status, headers });
}
