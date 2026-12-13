import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/authz";
import { getMcqExtractionUrl, setMcqExtractionUrl } from "@/lib/mcqConfig";

// GET is Management only: the address leads straight to the PC service, which has no sign-in of its own. The website's proxy reads it on the server.
export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;

  const url = await getMcqExtractionUrl();
  return NextResponse.json({ url });
}

// body: { url: string }
export async function PATCH(req) {
  const { error } = requireManagement(req);
  if (error) return error;

  const { url } = await req.json();
  if (!url || typeof url !== "string" || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "url must be a non-empty http(s) URL." }, { status: 400 });
  }
  await setMcqExtractionUrl(url.replace(/\/+$/, ""));
  return NextResponse.json({ url });
}
