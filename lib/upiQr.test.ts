import { describe, expect, it } from "vitest";
import { UPI_HANDLE } from "./paymentDetails";
import { upiUri } from "./upiQr";

describe("upiUri", () => {
  it("fills in payee, amount and invoice", () => {
    expect(upiUri("6000", "INV-0118")).toBe(`upi://pay?pa=${encodeURIComponent(UPI_HANDLE)}&pn=DivergenCIE%20Coaching&am=6000.00&cu=INR&tn=INV-0118`);
  });
  it("refuses odd amounts and invoice numbers", () => {
    for (const [a, i] of [["0", "INV-1"], ["-5", "INV-1"], ["abc", "INV-1"], ["9999999", "INV-1"], ["10", "x&pa=evil@upi"], [null, null]]) expect(upiUri(a, i)).toBeNull();
  });
});
