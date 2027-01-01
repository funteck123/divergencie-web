"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronRight, CircleHelp, Copy, CreditCard, Globe, QrCode, ShieldCheck, Smartphone, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/ui2/components/Button";
import { DialogContent } from "@/ui2/components/DialogContent";
import { ReportIssueDialog } from "@/ui2/components/ReportIssue";
import { Skeleton } from "@/ui2/components/Skeleton";
import { copyText } from "@/ui2/features/templates/CopyButton";
import { apiFetch } from "@/ui2/queries/client";
import { stripeLink } from "./portalLogic";
import "./PayOnline.css";

export interface PayMethod { kind: "upi" | "stripe"; label: string; upiId?: string; qr?: string; url?: string }

type Way = "id" | "qr" | "card";

const money = (currency: string, amount: number) => {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

function Option({ icon, label, selected, onSelect }: { icon: ReactNode; label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" className="u2-paydlg__option" aria-pressed={selected} onClick={onSelect}>
      <span className="u2-paydlg__tile" aria-hidden="true">{icon}</span>
      <span className="u2-paydlg__label">{label}</span>
      <ChevronRight className="u2-paydlg__chev" aria-hidden="true" />
      <span className="u2-paydlg__tick" aria-hidden="true">{selected && <Check />}</span>
    </button>
  );
}

/** TKT-0475: one Pay button per unpaid invoice. It opens the ways to pay in that invoice's own currency: UPI ID or QR for INR, a card link for every currency. */
export function PayOnline({ invoiceId, currency, amount, email }: { invoiceId: string; currency: string; amount: number; email?: string }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Way>("id");
  const [copied, setCopied] = useState(false);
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

  async function copy() {
    if (!(await copyText(upi?.upiId ?? ""))) return void toast.error("Could not copy. Select the UPI ID and copy it by hand.");
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  function proceed() {
    if (way === "card") window.open(cardUrl, "_blank", "noopener,noreferrer");
    else toast.message("After paying, tap Mark as paid on the invoice.");
    setOpen(false);
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setChosen("id"); setCopied(false); setOpen(true); }}>Pay online</Button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="u2-portal u2-paydlg__overlay" />
          <DialogContent className="u2-portal u2-paydlg" aria-describedby={undefined}>
            <header className="u2-paydlg__head">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="u2-paydlg__logo" src="/ui2/logo/icon-64.png" alt="" width={44} height={44} />
              <div className="u2-paydlg__titles">
                <Dialog.Title className="u2-paydlg__title">Pay Online</Dialog.Title>
                <p className="u2-paydlg__sub">
                  <span>Invoice: {invoiceId}</span>
                  <span>Amount: <strong>{money(currency, amount)}</strong></span>
                </p>
              </div>
              <Dialog.Close className="u2-paydlg__close" aria-label="Close"><X aria-hidden="true" /></Dialog.Close>
            </header>

            <div className="u2-paydlg__body">
              <h3 className="u2-paydlg__heading"><CreditCard aria-hidden="true" />Choose Payment Method</h3>
              {methods.isPending && <Skeleton height={200} label="Loading payment methods" />}
              {methods.isError && <p role="alert" className="u2-error">Could not load the payment methods. Close this and try again.</p>}
              {methods.data && (
                <>
                  <div className="u2-paydlg__options" role="group" aria-label="Payment method">
                    {upi && <Option icon={<Smartphone />} label="UPI ID (GPay)" selected={way === "id"} onSelect={() => setChosen("id")} />}
                    {upi && <Option icon={<QrCode />} label="QR Code" selected={way === "qr"} onSelect={() => setChosen("qr")} />}
                    {card && <Option icon={<Globe />} label={upi ? "International Card" : card.label} selected={way === "card"} onSelect={() => setChosen("card")} />}
                  </div>

                  {way === "id" && upi && (
                    <div className="u2-paydlg__panel">
                      <span className="u2-paydlg__shield" aria-hidden="true"><ShieldCheck /></span>
                      <div className="u2-paydlg__upi">
                        <span className="u2-paydlg__caption">Your UPI ID</span>
                        <strong className="u2-paydlg__id">{upi.upiId}</strong>
                        <button type="button" className="u2-paydlg__copy" onClick={() => void copy()}><Copy aria-hidden="true" />Copy</button>
                      </div>
                      <span className="u2-paydlg__copied" role="status">{copied && <><Check aria-hidden="true" />Copied!</>}</span>
                    </div>
                  )}
                  {way === "qr" && upi && (
                    <div className="u2-paydlg__panel u2-paydlg__panel--stack">
                      {/* the picture is served only to signed-in people; the browser sends its cookie with the request */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="u2-paydlg__qr" src={`${upi.qr}?amount=${amount.toFixed(2)}&invoice=${encodeURIComponent(invoiceId)}`} alt={`UPI QR code for ${amount.toFixed(2)} rupees`} width={240} height={240} />
                      <span className="u2-paydlg__caption">Scan with any UPI app. {money(currency, amount)} is filled in.</span>
                    </div>
                  )}
                  {way === "card" && (
                    <div className="u2-paydlg__panel">
                      <span className="u2-paydlg__shield" aria-hidden="true"><CreditCard /></span>
                      <span className="u2-paydlg__caption">Continue opens Stripe&apos;s secure card page in a new tab.</span>
                    </div>
                  )}

                  <p className="u2-paydlg__trust"><ShieldCheck aria-hidden="true" /><span>DivergenCIE never sees your card or PIN</span></p>
                  <button type="button" className="u2-paydlg__go" onClick={proceed}>Continue<ArrowRight aria-hidden="true" /></button>
                </>
              )}
              <button type="button" className="u2-paydlg__help" onClick={() => { setOpen(false); setHelp(true); }}><CircleHelp aria-hidden="true" />Need Help?</button>
            </div>
          </DialogContent>
        </Dialog.Portal>
      </Dialog.Root>
      {help && <ReportIssueDialog open={help} onOpenChange={setHelp} />}
    </>
  );
}
