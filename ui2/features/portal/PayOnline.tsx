"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui2/components/Button";
import { ReportIssueDialog } from "@/ui2/components/ReportIssue";
import { Sheet } from "@/ui2/components/Sheet";
import { Skeleton } from "@/ui2/components/Skeleton";
import { CopyButton } from "@/ui2/features/templates/CopyButton";
import { apiFetch } from "@/ui2/queries/client";
import { stripeLink } from "./portalLogic";
import "./portal.css";

export interface PayMethod { kind: "upi" | "stripe"; label: string; upiId?: string; qr?: string; url?: string }

type Way = "id" | "qr" | "card";

/** TKT-0475: one Pay button per unpaid invoice. It opens the ways to pay in that invoice's own currency: UPI ID or QR for INR, a card link for every currency. */
export function PayOnline({ invoiceId, currency, amount, email, overview }: { invoiceId: string; currency: string; amount: number; email?: string; /** the lines of the fee message: name, course, month, total */ overview: readonly [string, string][] }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Way>("id");
  const [help, setHelp] = useState(false);
  const methods = useQuery({
    queryKey: ["payment-methods", currency],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiFetch<{ currency: string; methods: PayMethod[] }>(`/api/payment-methods?currency=${encodeURIComponent(currency)}`)).methods,
  });
  const upi = methods.data?.find((m) => m.kind === "upi");
  const card = methods.data?.find((m) => m.kind === "stripe");
  const way: Way = upi ? chosen : "card"; // other currencies only have the card
  const cardUrl = card ? (stripeLink(card.url, invoiceId, email) ?? card.url) : undefined;

  function proceed() {
    if (way === "card") window.open(cardUrl, "_blank", "noopener,noreferrer");
    else toast.message("After paying, tap Mark as paid on the invoice.");
    setOpen(false);
  }

  const choice = (id: Way, label: string) => (
    <Button size="sm" variant={way === id ? "secondary" : "ghost"} aria-pressed={way === id} onClick={() => setChosen(id)}>{label}</Button>
  );

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setChosen("id"); setOpen(true); }}>Pay online</Button>
      <Sheet open={open} onOpenChange={setOpen} title="Pay online" subtitle={`${invoiceId}: ${currency} ${amount.toFixed(2)}`}
        footer={
          /* TKT-0645: the receipt note and the two buttons stay at the bottom whatever is shown above */
          <div className="u2-pay__foot">
            {methods.data && <p className="u2-muted">Make sure to email the receipt to the team via the official address: finance@divergencie.co.uk. Thank you! ✨</p>}
            <div className="u2-pay__actions">
              {methods.data && <Button variant="primary" onClick={proceed}>Continue</Button>}
              <Button variant="ghost" onClick={() => { setOpen(false); setHelp(true); }}>Need help?</Button>
            </div>
          </div>
        }>
        {methods.isPending && <Skeleton height={200} label="Loading payment methods" />}
        {methods.isError && <p role="alert" className="u2-error">Could not load the payment methods. Close this and try again.</p>}
        {methods.data && (
          <div className="u2-rows">
            {/* the same parts, in the same order and words, as the fee message staff send on WhatsApp */}
            <div>
              {overview.map(([label, value]) => (
                <div key={label} className="u2-cardrow"><span className="u2-muted">{label}</span><span>{value}</span></div>
              ))}
            </div>
            <div className="u2-pay__ways" role="group" aria-label="Payment method">
              {upi && choice("id", "UPI ID (GPay)")}
              {upi && choice("qr", "QR code")}
              {card && choice("card", upi ? "International card" : card.label)}
            </div>

            {way === "id" && upi && (
              <div className="u2-pay">
                <strong className="u2-strong">CHECK ACCOUNT DETAILS:</strong>
                <span className="u2-muted">GPAY / UPI ID</span>
                <span className="u2-pay__idrow">
                  <strong className="u2-pay__id">{upi.upiId}</strong>
                  <CopyButton text={upi.upiId ?? ""} label="UPI ID" />
                </span>
              </div>
            )}
            {way === "qr" && upi && (
              <div className="u2-pay">
                {/* the picture is served only to signed-in people; the browser sends its cookie with the request */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="u2-pay__qr" src={`${upi.qr}?amount=${amount.toFixed(2)}&invoice=${encodeURIComponent(invoiceId)}`} alt={`UPI QR code for ${amount.toFixed(2)} rupees`} width={240} height={240} />
                <span className="u2-muted">Scan with any UPI app. The amount is filled in.</span>
              </div>
            )}
            {way === "card" && <p className="u2-muted">Continue opens Stripe&apos;s card page in a new tab.</p>}
          </div>
        )}
      </Sheet>
      {help && <ReportIssueDialog open={help} onOpenChange={setHelp} />}
    </>
  );
}
