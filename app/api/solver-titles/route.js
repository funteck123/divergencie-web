import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { loadFullLibrary } from "@/lib/solverCache";
import { getSharedGrading } from "@/lib/solverGrading";
import { savedTitles } from "@/lib/solverGradingMeta";

// TKT-0455: paper titles for the Question Solver (what GET /api/mcq/paper-titles gave, in the same shape { titles, subjects }), answered without the PC.
// Unfiltered by enrollment on purpose, like the old route: a past attempt's title must stay readable after an enrollment ends.
// Sources: the saved full library, then the picture dataset's index for papers the saved library does not have.
export async function GET(req) {
  const { error } = requireSession(req);
  if (error) return error;
  const found = await savedTitles({ loadLibrary: loadFullLibrary, loadIndex: () => getSharedGrading().store.loadIndex() });
  if (!found) return NextResponse.json({ error: "Paper titles are not available right now." }, { status: 503 });
  return NextResponse.json(found);
}
