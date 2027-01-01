"use client";

import { GuideButton } from "@/ui2/features/guides/GuideButton";
import { useState } from "react";
import { PeekBox } from "@/ui2/components/DataTable";
import { amountDueInOwnCurrency } from "@/lib/billing";
import { formatDate } from "@/lib/formatDate";
import { LinkButton } from "@/ui2/components/Button";
import { periodKeyLabel } from "@/ui2/features/billing/billingLogic";
import { InvoicePaid } from "@/ui2/features/portal/Controls";
import { PayOnline } from "@/ui2/features/portal/PayOnline";
import { attendedHours, billPeriod, billServiceNames, visibleBills } from "@/ui2/features/portal/portalLogic";
import type { BillRecord, ServiceRecord } from "@/ui2/queries/types";

interface Props {
  bills: readonly BillRecord[] | undefined;
  services: readonly ServiceRecord[];
  currency: string;
  email?: string;
  studentName: string;
  onMarkUnpaid: (id: string) => Promise<void>;
  onConfirmPaid: (id: string, file: File) => Promise<void>;
}

const money = (currency: string, n: number) => `${currency} ${n.toFixed(2)}`;

/** "My Invoices": one line per month, opening onto the invoice and its actions. */
export function InvoicesSection({ bills, services, currency, email, studentName, onMarkUnpaid, onConfirmPaid }: Props) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const periods = new Map<number, BillRecord[]>();
  for (const b of visibleBills(bills)) periods.set(billPeriod(b), [...(periods.get(billPeriod(b)) ?? []), b]);
  const flip = (p: number) => setOpen((s) => { const n = new Set(s); if (!n.delete(p)) n.add(p); return n; });

  return (
    <section className="stu-card" data-tour="invoices" aria-label="My Invoices">
      <div className="stu-head"><h2>My Invoices</h2><GuideButton guide="payment" title="How to pay your invoice" /></div>
      {periods.size === 0 ? <p className="u2-muted">No invoices yet.</p> : (
        <PeekBox count={1.5}>
          <div className="stu-list">
            {[...periods].sort(([a], [b]) => b - a).map(([period, list]) => (
              <div key={period}>
                <button type="button" className="stu-period" aria-expanded={open.has(period)} onClick={() => flip(period)}>
                  <span className="u2-topic__arrow" aria-hidden="true">▶</span> Period: {periodKeyLabel(String(period))} <span className="u2-muted">({list.length})</span>
                </button>
                {open.has(period) && (
                  <ul className="stu-list">
                    {list.map((b) => {
                      const id = String(b.InvoiceID);
                      const own = b.Currency || "INR";
                      const due = Number(amountDueInOwnCurrency(b));
                      const names = billServiceNames(b, services).join(", ");
                      const converted = own !== currency && b.ConvertedDue != null ? money(currency, Number(b.ConvertedDue)) : "";
                      return (
                        <li key={id} className="stu-item u2-cards__item">
                          <strong>{names}</strong>
                          <div className="stu-head">
                            <span className="u2-muted">{b.SentAt ? `Sent ${formatDate(b.SentAt) as string} · ` : ""}{attendedHours(b)} attended hrs</span>
                            <strong>{money(own, due)}</strong>
                          </div>
                          {(Number(b.Amount) !== due || converted) && <span className="u2-muted">Amount {money(own, Number(b.Amount))}{converted ? ` · Total due ${converted}` : ""}</span>}
                          <div className="stu-actions">
                            <InvoicePaid invoice={b} onMarkUnpaid={onMarkUnpaid} onConfirmPaid={onConfirmPaid} />
                            {!b.StudentPaidFlag && b.Status === "Sent" && (
                              <PayOnline invoiceId={id} currency={own} amount={due} email={email} overview={[
                                ["Student Name", studentName],
                                ["Course", names],
                                ["Month(s)", new Date(Number(b.Year), Number(b.Month) - 1).toLocaleString("en-GB", { month: "long", year: "numeric" })],
                                ["Total due", `${money(own, due)}${own !== "INR" && b.INRDue != null ? ` (${money("INR", Number(b.INRDue))})` : ""}`],
                              ]} />
                            )}
                            <LinkButton href={`/api/invoices/pdf?invoiceId=${id}`} download>PDF</LinkButton>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </PeekBox>
      )}
    </section>
  );
}
