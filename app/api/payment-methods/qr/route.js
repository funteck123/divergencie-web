import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { readUpiQr } from "@/lib/paymentAssets";
import { upiQrPng, upiUri } from "@/lib/upiQr";

// TKT-0475: the UPI QR picture, for signed-in people only (private storage, not a public file).
export async function GET(req) {
  const { error } = requireSession(req);
  if (error) return error;
  // with ?amount and ?invoice the QR is made for that invoice; without them it is the stored picture
  const q = new URL(req.url).searchParams;
  const uri = upiUri(q.get("amount"), q.get("invoice"));
  try {
    const png = uri ? await upiQrPng(uri) : await readUpiQr();
    if (!png) return NextResponse.json({ error: "No QR has been added yet." }, { status: 404 });
    return new NextResponse(png, { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 503 });
  }
}
