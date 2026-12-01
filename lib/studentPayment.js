// TKT-0475: how a student or parent pays one invoice, by the invoice's own currency. INR gets the UPI QR (the picture lives in private storage, see
// lib/paymentAssets.js) plus the international card link; every other currency gets the Stripe link for that currency, or the international one when
// that currency has none. The values come from lib/paymentDetails.js, the one place they are kept.
import { STRIPE_LINKS, UPI_HANDLE } from "@/lib/paymentDetails";

const CURRENCY = /^[A-Z]{3}$/;

export function paymentMethodsFor(currency) {
  const cur = CURRENCY.test(String(currency || "").toUpperCase()) ? String(currency).toUpperCase() : "INR";
  const international = { kind: "stripe", label: cur === "INR" ? "Pay by card (international)" : `Pay by card (${STRIPE_LINKS[cur] ? cur : "international"})`, url: STRIPE_LINKS[cur] || STRIPE_LINKS.GBP };
  if (cur === "INR") return { currency: cur, methods: [{ kind: "upi", label: "Pay with UPI", upiId: UPI_HANDLE, qr: "/api/payment-methods/qr" }, { ...international, url: STRIPE_LINKS.GBP }] };
  return { currency: cur, methods: [international] };
}
