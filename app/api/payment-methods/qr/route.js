import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { readUpiQr } from "@/lib/paymentAssets";

// TKT-0475: the UPI QR picture, for signed-in people only (private storage, not a public file).
export async function GET(req) {
  const { error } = requireSession(req);
  if (error) return error;
  try {
    const png = await readUpiQr();
    if (!png) return NextResponse.json({ error: "No QR has been added yet." }, { status: 404 });
    return new NextResponse(png, { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 503 });
  }
}
