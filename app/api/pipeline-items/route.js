import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/authz";
import { readCollections } from "@/lib/db";

// Every trial and interview item in one small reply. The Pipeline used to ask /api/me once per pending account (about 400 KB each).
export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;
  const db = await readCollections(["trialItems", "interviewItems"]);
  return NextResponse.json({ trialItems: db.trialItems, interviewItems: db.interviewItems });
}
