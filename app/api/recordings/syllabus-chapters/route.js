import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/authz";
import chapters from "@/lib/syllabusChapters.json";

// Every syllabus chapter of every subject (code, number, title), Management only. The Recordings page lists the ones that have no recording yet.
export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;
  return NextResponse.json({ chapters });
}
