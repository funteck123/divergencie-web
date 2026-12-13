import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { readHandwriting, saveHandwriting } from "@/lib/solverHandwriting";

// TKT-0563: save (POST) and show (GET ?path=) the picture of a handwritten answer. The bucket is private; only this route reads it.
export async function POST(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const reply = await saveHandwriting(session, body);
  return NextResponse.json(reply.body, { status: reply.status });
}

export async function GET(req) {
  const { session, error } = requireSession(req);
  if (error) return error;
  const reply = await readHandwriting(session, new URL(req.url).searchParams.get("path") || "");
  if (!reply.bytes) return NextResponse.json(reply.body, { status: reply.status });
  return new NextResponse(reply.bytes, { status: 200, headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
