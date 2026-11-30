import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/authz";
import { cleanRow, readDataset, writeDataset } from "@/lib/recordingDataset";

// The recording catalogue, Management only: it names instructors and holds unlisted video ids.

export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;
  const data = await readDataset();
  return NextResponse.json(data ?? { updated: null, rows: [] });
}

export async function POST(req) {
  const { error } = requireManagement(req);
  if (error) return error;
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.rows) || body.rows.length === 0 || body.rows.length > 5000) return NextResponse.json({ error: "rows must be a list of 1 to 5000 recordings." }, { status: 400 });
  const rows = body.rows.map(cleanRow).filter(Boolean);
  if (rows.length !== body.rows.length) return NextResponse.json({ error: "Every row needs a key. Nothing was saved." }, { status: 400 });
  try { await writeDataset(rows); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 503 }); }
  return NextResponse.json({ saved: rows.length });
}
