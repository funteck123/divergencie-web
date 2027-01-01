"use client";

import { GuideButton } from "@/ui2/features/guides/GuideButton";
import { useState } from "react";
import { amountDueInOwnCurrency } from "@/lib/billing";
import { formatDate } from "@/lib/formatDate";
import { LinkButton } from "@/ui2/components/Button";
import { Combobox } from "@/ui2/components/Combobox";
import { DataTable, type Column } from "@/ui2/components/DataTable";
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
  const [q, setQ] = useState("");
  const [show, setShow] = useState("all");
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);

  const all = visibleBills(bills);
  const ownOf = (b: BillRecord) => b.Currency || "INR";
  const dueOf = (b: BillRecord) => Number(amountDueInOwnCurrency(b));
  const namesOf = (b: BillRecord) => billServiceNames(b, services).join(", ");
  const statusOf = (b: BillRecord) => (b.Status === "Paid" ? "Paid" : b.StudentPaidFlag ? "Marked as paid" : "Unpaid");
  const needle = q.trim().toLowerCase();
  const rows = all.filter(
    (b) =>
      (show === "all" || (show === "paid" ? statusOf(b) !== "Unpaid" : statusOf(b) === "Unpaid")) &&
      (!needle || `${namesOf(b)} ${periodKeyLabel(String(billPeriod(b)))} ${b.InvoiceID}`.toLowerCase().includes(needle)),
  );

  // the converted total, said only when the account's currency differs from the invoice's
  const extra = (b: BillRecord) => {
    const converted = ownOf(b) !== currency && b.ConvertedDue != null ? money(currency, Number(b.ConvertedDue)) : "";
    return Number(b.Amount) !== dueOf(b) || converted ? `Amount ${money(ownOf(b), Number(b.Amount))}${converted ? ` · Total due ${converted}` : ""}` : "";
  };
  const actions = (b: BillRecord) => {
    const id = String(b.InvoiceID);
    const own = ownOf(b);
    const due = dueOf(b);
    return (
      <div className="v3-actions">
        <InvoicePaid invoice={b} onMarkUnpaid={onMarkUnpaid} onConfirmPaid={onConfirmPaid} />
        {!b.StudentPaidFlag && b.Status === "Sent" && (
          <PayOnline invoiceId={id} currency={own} amount={due} email={email} overview={[
            ["Student Name", studentName],
            ["Course", namesOf(b)],
            ["Month(s)", new Date(Number(b.Year), Number(b.Month) - 1).toLocaleString("en-GB", { month: "long", year: "numeric" })],
            ["Total due", `${money(own, due)}${own !== "INR" && b.INRDue != null ? ` (${money("INR", Number(b.INRDue))})` : ""}`],
          ]} />
        )}
        <LinkButton href={`/api/invoices/pdf?invoiceId=${id}`} download>PDF</LinkButton>
      </div>
    );
  };
  const sent = (b: BillRecord) => (b.SentAt ? (formatDate(b.SentAt) as string) : "—");

  const cols: Column<BillRecord>[] = [
    { id: "course", header: "Course", lines: 2, sortValue: namesOf, tip: namesOf, cell: namesOf },
    { id: "period", header: "Period", width: 100, sortValue: billPeriod, valueLabel: (v) => periodKeyLabel(v), cell: (b) => periodKeyLabel(String(billPeriod(b))) },
    { id: "sent", header: "Sent", width: 100, filterable: false, sortValue: (b) => String(b.SentAt ?? ""), cell: sent },
    { id: "hours", header: "Attended hrs", width: 100, numeric: true, filterable: false, cell: (b) => attendedHours(b) },
    { id: "due", header: "Total due", width: 130, numeric: true, filterable: false, sortValue: dueOf, tip: (b) => extra(b) || money(ownOf(b), dueOf(b)), cell: (b) => <strong>{money(ownOf(b), dueOf(b))}</strong> },
    { id: "status", header: "Status", width: 130, sortValue: statusOf, cell: statusOf },
    { id: "actions", header: "", width: 300, cell: actions },
  ];

  return (
    <section className="u2-box" data-tour="invoices" aria-label="My Invoices">
      <div className="u2-toolbar"><h2>My Invoices</h2><GuideButton guide="payment" title="How to pay your invoice" /></div>
      {all.length === 0 ? <p className="u2-muted">No invoices yet.</p> : (
        <>
          <div className="u2-toolbar u2-schedbar">
            <div ref={setToolsSlot} />
            <div className="u2-minw">
              <Combobox aria-label="Payment state" value={show} onChange={(v) => setShow(v || "all")} options={[{ value: "all", label: "All" }, { value: "unpaid", label: "Unpaid" }, { value: "paid", label: "Paid" }]} />
            </div>
            <input type="search" className="u2-search u2-search--end" placeholder="Search invoice…" aria-label="Search invoices" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <DataTable toolsInto={toolsSlot} caption="My invoices" rows={rows} columns={cols} rowKey={(b) => String(b.InvoiceID)} initialSort={{ id: "period", dir: "desc" }} initialGroup="period" peek={1.5} keepTools
            emptyText="No matches."
            card={(b) => (
              <div className="v3-item">
                <strong>{namesOf(b)}</strong>
                <div className="v3-head">
                  <span className="u2-muted">{b.SentAt ? `Sent ${sent(b)} · ` : ""}{attendedHours(b)} attended hrs</span>
                  <strong>{money(ownOf(b), dueOf(b))}</strong>
                </div>
                {extra(b) && <span className="u2-muted">{extra(b)}</span>}
                {actions(b)}
              </div>
            )} />
        </>
      )}
    </section>
  );
}
