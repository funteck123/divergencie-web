"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button, LinkButton } from "@/ui2/components/Button";
import { Sheet } from "@/ui2/components/Sheet";
import { Skeleton } from "@/ui2/components/Skeleton";
import { apiFetch } from "@/ui2/queries/client";
import { CopyButton } from "@/ui2/features/templates/CopyButton";
import { stripeLink } from "./portalLogic";

export interface PayMethod { kind: "upi" | "stripe"; label: string; upiId?: string; qr?: string; url?: string }

/** TKT-0475: one Pay button per unpaid invoice. It opens the ways to pay in that invoice's own currency: the UPI QR for INR, a card link for every currency. */
export function PayOnline({ invoiceId, currency, amount, email }: { invoiceId: string; currency: string; amount: number; email?: string }) {
  const [open, setOpen] = useState(false);
  const [way, setWay] = useState<"id" | "qr" | null>(null); // INR only: how the person chose to pay
  const methods = useQuery({
    queryKey: ["payment-methods", currency],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiFetch<{ currency: string; methods: PayMethod[] }>(`/api/payment-methods?currency=${encodeURIComponent(currency)}`)).methods,
  });
  const upi = methods.data?.find((m) => m.kind === "upi");
  const cards = methods.data?.filter((m) => m.kind === "stripe") ?? [];
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setWay(null); setOpen(true); }}>Pay online</Button>
      <Sheet open={open} onOpenChange={setOpen} title="Pay online" subtitle={`${invoiceId}: ${currency} ${amount.toFixed(2)}`}>
        {methods.isPending && <Skeleton height={160} label="Loading payment methods" />}
        {methods.isError && <p role="alert" className="u2-error">Could not load the payment methods. Close this and try again.</p>}
        {methods.data && (
          <div className="u2-rows">
            {upi && (
              <>
                <Button variant={way === "id" ? "primary" : "ghost"} aria-pressed={way === "id"} onClick={() => setWay("id")}>UPI ID (GPay)</Button>
                <Button variant={way === "qr" ? "primary" : "ghost"} aria-pressed={way === "qr"} onClick={() => setWay("qr")}>QR code</Button>
              </>
            )}
            {/* the card choice goes straight to Stripe */}
            {cards.map((m) => (
              <LinkButton key={m.label} href={stripeLink(m.url, invoiceId, email) ?? m.url ?? "#"} target="_blank" rel="noreferrer">{upi ? "International card" : m.label}</LinkButton>
            ))}
            {upi && way === "id" && (
              <div className="u2-pay__manual">
                <span>UPI ID:</span>
                <strong className="u2-pay__number">{upi.upiId}</strong>
                <CopyButton text={upi.upiId ?? ""} label="UPI ID" />
              </div>
            )}
            {upi && way === "qr" && (
              <section className="u2-pay">
                {/* the picture is served only to signed-in people; the browser sends its cookie with the request */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="u2-pay__qr" src={`${upi.qr}?amount=${amount.toFixed(2)}&invoice=${encodeURIComponent(invoiceId)}`} alt={`UPI QR code for ${amount.toFixed(2)} rupees`} width={240} height={240} />
                <strong className="u2-strong">₹{amount.toFixed(2)} is already filled in</strong>
              </section>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
