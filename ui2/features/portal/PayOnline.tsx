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
  const methods = useQuery({
    queryKey: ["payment-methods", currency],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiFetch<{ currency: string; methods: PayMethod[] }>(`/api/payment-methods?currency=${encodeURIComponent(currency)}`)).methods,
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Pay online</Button>
      <Sheet open={open} onOpenChange={setOpen} title="Pay online" subtitle={`${invoiceId}: ${currency} ${amount.toFixed(2)}`}>
        {methods.isPending && <Skeleton height={160} label="Loading payment methods" />}
        {methods.isError && <p role="alert" className="u2-error">Could not load the payment methods. Close this and try again.</p>}
        {methods.data && (
          <div className="u2-rows">
            {methods.data.map((m) =>
              m.kind === "upi" ? (
                <section key="upi" className="u2-pay">
                  <h3 className="u2-pay__title">{m.label}</h3>
                  {/* paying by hand comes first: the number is the big thing, the QR is the second way */}
                  <div className="u2-pay__manual">
                    <span>In your UPI app, send <strong>₹{amount.toFixed(2)}</strong> to</span>
                    <strong className="u2-pay__number">{m.upiId?.split("@")[0]}</strong>
                    <CopyButton text={m.upiId?.split("@")[0] ?? ""} label="UPI number" />
                    <span className="u2-pay__id">UPI ID: {m.upiId}</span>
                  </div>
                  <span>Or scan this QR, with the amount filled in</span>
                  {/* the picture is served only to signed-in people; the browser sends its cookie with the request */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="u2-pay__qr" src={`${m.qr}?amount=${amount.toFixed(2)}&invoice=${encodeURIComponent(invoiceId)}`} alt={`UPI QR code for ${amount.toFixed(2)} rupees`} width={240} height={240} />
                </section>
              ) : (
                <LinkButton key={m.label} href={stripeLink(m.url, invoiceId, email) ?? m.url ?? "#"} target="_blank" rel="noreferrer">{m.label}</LinkButton>
              )
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
