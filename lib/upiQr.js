// A UPI QR for one invoice: the same payee as DivergenCIE's own QR picture, with the amount and invoice number filled in.
import QRCode from "qrcode";
import { UPI_HANDLE } from "@/lib/paymentDetails";

const PAYEE = "DivergenCIE Coaching";
const INVOICE = /^[A-Z]{2,5}-\d{1,8}$/;

/** The upi:// address, or null when the amount or invoice number is not a sensible one. */
export function upiUri(amount, invoice) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0 || value > 200000 || !INVOICE.test(String(invoice || ""))) return null;
  return `upi://pay?pa=${encodeURIComponent(UPI_HANDLE)}&pn=${encodeURIComponent(PAYEE)}&am=${value.toFixed(2)}&cu=INR&tn=${invoice}`;
}

export const upiQrPng = (uri) => QRCode.toBuffer(uri, { width: 480, margin: 2 });
