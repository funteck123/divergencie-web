import { describe, expect, it } from "vitest";
import { STRIPE_LINKS, UPI_HANDLE } from "./paymentDetails";
import { paymentMethodsFor } from "./studentPayment";

// TKT-0475: the ways to pay depend on the invoice's own currency.
describe("paymentMethodsFor", () => {
  it("INR: the UPI QR first, then the international card link", () => {
    const r = paymentMethodsFor("INR") as { methods: { kind: string; url?: string; upiId?: string; qr?: string }[] };
    expect(r.methods.map((m) => m.kind)).toEqual(["upi", "stripe"]);
    expect(r.methods[0]).toMatchObject({ upiId: UPI_HANDLE, qr: "/api/payment-methods/qr" });
    expect(r.methods[1].url).toBe(STRIPE_LINKS.GBP);
  });
  it("a currency with its own link gets that link", () => {
    for (const cur of ["MYR", "USD", "SAR", "GBP"]) {
      const r = paymentMethodsFor(cur) as { methods: { url?: string }[] };
      expect(r.methods).toHaveLength(1);
      expect(r.methods[0].url).toBe(STRIPE_LINKS[cur as keyof typeof STRIPE_LINKS]);
    }
  });
  it("another currency falls back to the international link", () => {
    expect((paymentMethodsFor("AED") as { methods: object[] }).methods[0]).toMatchObject({ kind: "stripe", url: STRIPE_LINKS.GBP, label: "Pay by card (international)" });
  });
  it("a missing or odd currency is treated as INR, never as a path or script", () => {
    for (const bad of [null, undefined, "", "inr!", "<script>", "../x"]) expect(paymentMethodsFor(bad as string).currency).toBe("INR");
    expect(paymentMethodsFor("usd").currency).toBe("USD");
  });
});
