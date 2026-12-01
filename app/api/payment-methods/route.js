import { NextResponse } from "next/server";
import { requireSession } from "@/lib/authz";
import { paymentMethodsFor } from "@/lib/studentPayment";

// TKT-0475: signed-in people ask how to pay an invoice in a currency. Nothing here changes data.
export async function GET(req) {
  const { error } = requireSession(req);
  if (error) return error;
  const currency = new URL(req.url).searchParams.get("currency");
  return NextResponse.json(paymentMethodsFor(currency), { headers: { "Cache-Control": "private, no-store" } });
}
