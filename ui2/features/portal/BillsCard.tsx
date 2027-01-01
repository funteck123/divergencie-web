"use client";

import { useMemo, useState } from "react";
import { amountDueInOwnCurrency } from "@/lib/billing";
import { formatDate } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button, LinkButton } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import type { BillRecord, ServiceRecord } from "@/ui2/queries/types";
import { InvoicePaid } from "./Controls";
import { Card } from "./Cards";
import { PayOnline } from "./PayOnline";
import { attendedHours, billPeriod, billServiceNames, visibleBills } from "./portalLogic";
import { periodKeyLabel } from "@/ui2/features/billing/billingLogic";
import "./portal.css";

export interface BillsCardProps {
  kind: "invoice" | "paycheck";
  title: string;
  bills: readonly BillRecord[] | undefined;
  services: readonly ServiceRecord[];
  currency: string;
  email?: string;
  /** Whose bills these are, for the overview in Pay online. */
  studentName?: string;
  /** Trial candidates see a shorter table (status badge, no hours, no service list). */
  compact?: boolean;
  onMarkUnpaid?: (id: string) => Promise<void>;
  onConfirmPaid?: (id: string, file: File) => Promise<void>;
  onMarkReceived?: (id: string) => Promise<void>;
  /** TKT-0411: undo a received mark made by mistake. */
  onMarkNotReceived?: (id: string) => Promise<void>;
  searchHint?: string;
}

/** The person's own invoices (pay online, proof of payment, PDF) or paychecks (mark received, PDF). Drafts are never shown. */
export function BillsCard({ kind, title, bills, services, currency, email, studentName, compact, onMarkUnpaid, onConfirmPaid, onMarkReceived, onMarkNotReceived }: BillsCardProps) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);
  const all = useMemo(() => visibleBills(kind === "paycheck" ? bills : bills?.filter(() => true)), [bills, kind]);
  const shown = useMemo(() => (compact ? (bills ?? []) : all), [compact, bills, all]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return shown.filter((b) => !needle || (compact ? String(b.Month).includes(needle) || String(b.Year).includes(needle) : billServiceNames(b, services).some((n) => n.toLowerCase().includes(needle))));
  }, [shown, q, services, compact]);
  const idOf = (b: BillRecord) => String(kind === "invoice" ? b.InvoiceID : b.PaycheckID);
  const flag = kind === "invoice" ? "StudentPaidFlag" : "StaffReceivedFlag";

  const cols: Column<BillRecord>[] = [
    { id: "period", header: "Period", width: 110, valueLabel: periodKeyLabel, sortValue: (b) => billPeriod(b), cell: (b) => <span className="u2-billhead"><span className="u2-billhead__period">{b.Month}/{b.Year}</span>{b.SentAt && <span className="u2-sub u2-billhead__sent"><span>Sent </span><span>{formatDate(b.SentAt) as string}</span></span>}</span> },
    ...(compact ? [] : ([{ id: "service", header: "Service", tip: (b: BillRecord) => billServiceNames(b, services).join(", "), cell: (b: BillRecord) => billServiceNames(b, services).join(", ") }, { id: "hours", header: "Attended hrs", width: 90, numeric: true, sortValue: (b: BillRecord) => attendedHours(b), cell: (b: BillRecord) => attendedHours(b) }] satisfies Column<BillRecord>[])),
    { id: "amount", header: "Amount", width: 110, numeric: true, sortValue: (b) => Number(b.Amount), cell: (b) => `${b.Currency || "INR"} ${Number(b.Amount).toFixed(2)}` },
    { id: "due", header: "Amount Due", width: 110, numeric: true, cell: (b) => `${b.Currency || "INR"} ${(amountDueInOwnCurrency(b) as number).toFixed(2)}` },
    // TKT-0622: on a phone this line is left out when it only repeats Amount Due (same currency)
    { id: "total", header: `Total Due (${currency})`, width: 130, numeric: true, cell: (b) => (b.ConvertedDue != null && (b.Currency || "INR") !== currency ? `${currency} ${Number(b.ConvertedDue).toFixed(2)}` : (b.Currency || "INR") === currency ? <span className="u2-samedue">{currency} {(b.ConvertedDue != null ? Number(b.ConvertedDue) : (amountDueInOwnCurrency(b) as number)).toFixed(2)}</span> : "—") },
    ...(compact
      ? ([{ id: "status", header: "Status", width: 80, cell: (b: BillRecord) => <Badge kind={b.Status === "Sent" || b.Status === "Paid" ? "success" : "neutral"}>{b.Status}</Badge> }] satisfies Column<BillRecord>[])
      : ([{
          id: "paid", header: kind === "invoice" ? "Payment status" : "Received", width: kind === "invoice" ? 300 : 150,
          cell: (b: BillRecord) =>
            kind === "invoice" ? (
              <InvoicePaid invoice={b} onMarkUnpaid={onMarkUnpaid!} onConfirmPaid={onConfirmPaid!} />
            ) : (b as Record<string, unknown>)[flag] ? (
              <span className="u2-rows" style={{ gap: 2 }}>
                <span className="u2-inline"><Badge kind="success">Received ✓</Badge>{onMarkNotReceived && <Button size="sm" variant="ghost" loading={busy === idOf(b)} onClick={async () => { setBusy(idOf(b)); try { await onMarkNotReceived(idOf(b)); } finally { setBusy(null); } }}>Undo</Button>}</span>
                {b.ReceivedAt && <span className="u2-muted">{formatDate(b.ReceivedAt) as string}</span>}
              </span>
            ) : (
              <Button size="sm" variant="ghost" loading={busy === idOf(b)} onClick={async () => { setBusy(idOf(b)); try { await onMarkReceived!(idOf(b)); } finally { setBusy(null); } }}>Mark as received</Button>
            ),
        }] satisfies Column<BillRecord>[])),
    {
      id: "actions", header: kind === "invoice" ? "Payment method" : "", title: kind === "invoice" ? "Payment method" : "Actions", width: compact ? 260 : 180, // TKT-0620: the last line says what the buttons are for
      cell: (b) => {
        const canPay = kind === "invoice" && !(b as Record<string, unknown>)[flag] && b.Status === "Sent";
        return (
          <span className="u2-rowactions">
            {canPay && <PayOnline invoiceId={idOf(b)} currency={b.Currency || "INR"} amount={Number(amountDueInOwnCurrency(b))} email={email} overview={[
              ...(studentName ? ([["Student Name", studentName]] as [string, string][]) : []),
              ["Course", billServiceNames(b, services).join(", ")],
              ["Month(s)", new Date(Number(b.Year), Number(b.Month) - 1).toLocaleString("en-GB", { month: "long", year: "numeric" })],
              ["Total due", `${b.Currency || "INR"} ${Number(amountDueInOwnCurrency(b)).toFixed(2)}${(b.Currency || "INR") !== "INR" && b.INRDue != null ? ` (INR ${Number(b.INRDue).toFixed(2)})` : ""}`],
            ]} />}
            {compact && b.Status === "Sent" && <InvoicePaid invoice={b} onMarkUnpaid={onMarkUnpaid!} onConfirmPaid={onConfirmPaid!} />}
            {!compact && <LinkButton href={kind === "invoice" ? `/api/invoices/pdf?invoiceId=${idOf(b)}` : `/api/paychecks/pdf?paycheckId=${idOf(b)}`} download>PDF</LinkButton>}
          </span>
        );
      },
    },
  ];
  return (
    <Card title={title}>
      {/* TKT-0470: Filter and Group by on the left, a small search at the right of the same line. */}
      <div className="u2-toolbar">
        <div ref={setToolsSlot} />
        <input type="search" className="u2-search u2-search--end" placeholder={compact ? "Search month or year…" : "Search service…"} aria-label={`Search ${title}`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <DataTable toolsInto={toolsSlot} caption={title} peek={kind === "invoice" ? 1.5 : 2.5} rows={rows} columns={cols} rowKey={idOf} initialSort={{ id: "period", dir: "desc" }} emptyText={shown.length === 0 ? `No ${kind}s yet.` : "No matches."} />
    </Card>
  );
}
