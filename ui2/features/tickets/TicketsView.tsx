"use client";

import { usePortalContainer } from "@/ui2/components/DialogContent";
import { useToolsSlot } from "@/ui2/components/ToolsSlot";
import * as Popover from "@radix-ui/react-popover";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/formatDate";
import { Badge } from "@/ui2/components/Badge";
import { Button, LinkButton } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { CheckField, Field, TextArea } from "@/ui2/components/Field";
import { Sheet } from "@/ui2/components/Sheet";
import { TicketPicture } from "@/ui2/components/TicketPicture";
import { usePatchTicket, useReplyTicket, useTickets, useUptimeCheck } from "@/ui2/queries/tickets";
import type { TicketMeta, TicketRecord } from "@/ui2/queries/types";
import { useUsers } from "@/ui2/queries/users";
import "@/ui2/features/accounts/accounts.css";
import "@/ui2/features/billing/billing.css";
import "@/ui2/features/services/services.css";
import { ageLabel, headline, raisedBy, onHoldCount, openCount, senderLabel, ticketAgeDays, visibleTickets } from "./ticketLogic";

export function TicketsView() {
  const tools = useToolsSlot();
  const tickets = useTickets();
  const users = useUsers();
  const patch = usePatchTicket();
  const [showClosed, setShowClosed] = useState(false);
  const [showOnHold, setShowOnHold] = useState(false);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const all = useMemo(() => tickets.data ?? [], [tickets.data]);
  const label = (id: string) => senderLabel(users.data ?? [], id);
  const rows = useMemo(() => visibleTickets(all, { showClosed, showOnHold, search }, label), [all, showClosed, showOnHold, search, users.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = openCount(all);
  const hold = onHoldCount(all);

  const actions = (t: TicketRecord) => (
    <span className="u2-rowactions">
      {!t.ClosedAt ? (
        <CloseQuick ticket={t} onClose={async (message) => { await patch.mutateAsync({ ticketId: t.TicketID, action: "close", extra: { closeMessage: message } }); toast.success(`Closed ${t.TicketID}.`); }} />
      ) : (
        <Button size="sm" variant="ghost" onClick={async () => { try { await patch.mutateAsync({ ticketId: t.TicketID, action: "reopen" }); toast.success(`Reopened ${t.TicketID}.`); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not reopen."); } }}>
          Reopen
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => setOpenId(t.TicketID)}>
        Open
      </Button>
    </span>
  );

  const card = (t: TicketRecord) => (
    <div className="u2-card">
      <div className="u2-card__top">
        <span className="u2-mono">{t.TicketID}{t.OnHold && !t.ClosedAt ? " · on hold" : ""}</span>
        <span className="u2-muted">{formatDateTime(t.CreatedAt) as string}</span>
      </div>
      <button type="button" className="u2-namebtn" title="Open this ticket" onClick={() => setOpenId(t.TicketID)}>
        {headline(t)}
      </button>
      <span className="u2-muted">{raisedBy(t, label)}{t.Category ? ` · ${t.Category}` : ""}</span>
      <div className="u2-card__actions">{actions(t)}</div>
    </div>
  );

  const columns: Column<TicketRecord>[] = [
    {
      id: "id", header: "Ticket #", width: 110, sortValue: (t) => t.TicketID,
      cell: (t) => (
        <>
          <span className="u2-mono">{t.TicketID}</span>
          {t.OnHold && !t.ClosedAt && <span className="u2-sub">On hold</span>}
        </>
      ),
    },
    { id: "sender", header: "Sender", width: 190, lines: 2, sortValue: (t) => raisedBy(t, label), tip: (t) => raisedBy(t, label), cell: (t) => raisedBy(t, label) },
    { id: "category", header: "Category", width: 100, sortValue: (t) => t.Category ?? "", cell: (t) => t.Category || "—" },
    { id: "message", header: "Message", tip: (t) => (t.Title ? `${t.Title}\n${t.Message}` : t.Message), cell: (t) => (
      <button type="button" className="u2-namebtn" title="Open this ticket" onClick={() => setOpenId(t.TicketID)}>
        {headline(t)}
      </button>
    ) },
    { id: "notes", header: "Notes", width: 56, align: "center", sortValue: (t) => t.Notes?.length ?? 0, cell: (t) => t.Notes?.length || "—" },
    { id: "attachment", header: "Attachment", width: 90, cell: (t) => (t.AttachmentURL ? <LinkButton href={t.AttachmentURL} target="_blank">Link</LinkButton> : "—") },
    { id: "created", header: "Created", width: 130, sortValue: (t) => t.CreatedAt, cell: (t) => formatDateTime(t.CreatedAt) as string },
    { id: "age", header: "Age", width: 78, numeric: true, tip: (t) => (t.ClosedAt ? "Days from created to closed" : "Days open so far"), sortValue: (t) => ticketAgeDays(t), cell: (t) => <span className={!t.ClosedAt && ticketAgeDays(t) >= 7 ? "u2-form__error" : undefined}>{ageLabel(ticketAgeDays(t))}</span> },
    { id: "closed", header: "Closed", width: 130, sortValue: (t) => t.ClosedAt ?? "", cell: (t) => (t.ClosedAt ? (formatDateTime(t.ClosedAt) as string) : "—") },
    { id: "actions", header: "", title: "Actions", width: 150, cell: actions },
  ];

  return (
    <section className="u2-accounts">
      <div className="u2-toolbar">
        <h1>Tickets</h1>
        <span className="u2-rowactions">{open > 0 && <Badge kind="warning">{open} open</Badge>} {hold > 0 && <Badge kind="neutral">{hold} on hold</Badge>}</span>
      </div>
      <div className="u2-toolbar u2-ticketbar">
        <input type="search" className="u2-search" placeholder="Search sender or message…" aria-label="Search tickets" value={search} onChange={(e) => setSearch(e.target.value)} />
        <CheckField label="On hold" checked={showOnHold} onChange={setShowOnHold} />
        <CheckField label="Closed" checked={showClosed} onChange={setShowClosed} />
        {tools.slotEl}
      </div>
      {tickets.error ? (
        <div role="alert" className="u2-errorbox">
          Could not load tickets: {tickets.error.message}{" "}
          <Button size="sm" variant="ghost" onClick={() => void tickets.refetch()}>Try again</Button>
        </div>
      ) : (
        <DataTable toolsInto={tools.slot} caption="Tickets" rows={rows} columns={columns} rowKey={(t) => t.TicketID} card={card} loading={tickets.isPending} initialSort={{ id: "created", dir: "desc" }} emptyText={`No ${showClosed ? "" : "open "}tickets.`} />
      )}
      <UptimePanel />
      <ThreadSheet ticketId={openId} label={label} onClose={() => setOpenId(null)} />
    </section>
  );
}

/** Close with one click and an optional resolution note, from the row. */
function CloseQuick({ ticket, onClose }: { ticket: TicketRecord; onClose: (message: string) => Promise<void> }) {
  const portalContainer = usePortalContainer();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button size="sm" variant="primary" aria-label={`Close ${ticket.TicketID}`}>Close</Button>
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content className="u2-portal u2-approve" align="end" sideOffset={4}>
          <label className="u2-approve__label">
            Resolution note (optional)
            <TextArea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="u2-approve__row">
            <Button size="sm" variant="primary" loading={busy} onClick={async () => { setBusy(true); setError(""); try { await onClose(text); setOpen(false); } catch (e) { setError(e instanceof Error ? e.message : "Could not close."); } finally { setBusy(false); } }}>
              Confirm Close
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          </div>
          {error && <p role="alert" className="u2-form__error">{error}</p>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ThreadSheet({ ticketId, label, onClose }: { ticketId: string | null; label: (id: string) => string; onClose: () => void }) {
  const { data } = useTickets();
  const t = ticketId ? data?.find((x) => x.TicketID === ticketId) ?? null : null;
  return (
    <Sheet open={!!ticketId} onOpenChange={(o) => !o && onClose()} title={t ? `Ticket ${t.TicketID}` : "Ticket"} subtitle={t ? raisedBy(t, label) : undefined} wide>
      {t && <Thread key={t.TicketID} t={t} label={label} />}
    </Sheet>
  );
}

function Thread({ t, label }: { t: TicketRecord; label: (id: string) => string }) {
  const patch = usePatchTicket();
  const reply = useReplyTicket();
  const [mode, setMode] = useState<"" | "edit" | "close" | "hold">("");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [replyText, setReplyText] = useState("");
  const [error, setError] = useState("");

  async function sendReply() {
    setError("");
    try {
      await reply.mutateAsync({ ticketId: t.TicketID, reply: replyText });
      setReplyText("");
      toast.success("Reply sent. The sender can read it under My tickets.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the reply.");
    }
  }

  async function run(action: Parameters<typeof patch.mutateAsync>[0]["action"], extra: Record<string, unknown> | undefined, done: string) {
    setError("");
    try {
      await patch.mutateAsync({ ticketId: t.TicketID, action, extra });
      toast.success(done);
      setMode("");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      return false;
    }
  }

  return (
    <div className="u2-form">
      <div className="u2-rowactions">
        {t.ClosedAt ? <Badge kind="success">Closed {formatDateTime(t.ClosedAt) as string}</Badge> : t.OnHold ? <Badge kind="neutral">On hold</Badge> : <Badge kind="warning">Open</Badge>}
        {t.Category && <Badge kind="neutral">{t.Category}</Badge>}
        <span className="u2-muted">Created {formatDateTime(t.CreatedAt) as string}</span>
        {t.AttachmentURL && <LinkButton href={t.AttachmentURL} target="_blank">Attachment</LinkButton>}
      </div>
      {t.OnHold && !t.ClosedAt && t.OnHoldReason && <p className="u2-warnbox u2-prewrap">On hold: {t.OnHoldReason}</p>}
      {t.CloseMessage && <p className="u2-bill-hint u2-prewrap">Resolution: {t.CloseMessage}</p>}

      {t.Title && <strong className="u2-strong">{t.Title}</strong>}

      {mode === "edit" ? (
        <Field label="Message">
          <TextArea rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </Field>
      ) : (
        <p className="u2-prewrap">{t.Message}</p>
      )}

      {t.HasImage && <TicketPicture ticketId={t.TicketID} label="Show screenshot" />}
      {t.Meta && <ScreenDetails meta={t.Meta} />}

      {Array.isArray(t.Replies) && t.Replies.length > 0 && (
        <div className="u2-rows">
          <span className="u2-muted">Conversation (the sender sees this)</span>
          {t.Replies.map((r, i) => (
            <div key={i} className="u2-box u2-box--inner u2-prewrap">
              <span className="u2-muted">{r.ByType === "Management" ? `Support · ${label(r.By)}` : label(r.By)} · {formatDateTime(r.At) as string}</span>
              <span>{r.Text}</span>
            </div>
          ))}
        </div>
      )}

      {Array.isArray(t.Notes) && t.Notes.length > 0 && (
        <div className="u2-rows">
          <span className="u2-muted">Internal notes (hidden from the sender)</span>
          {t.Notes.map((n, i) => (
            <div key={i} className="u2-box u2-box--inner u2-prewrap">
              <span className="u2-muted">{label(n.By)} · {formatDateTime(n.At) as string}</span>
              <span>{n.Text}</span>
            </div>
          ))}
        </div>
      )}

      {mode === "close" && (
        <Field label={t.ClosedAt ? "Resolution note" : "Resolution note (optional)"}>
          <TextArea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </Field>
      )}
      {mode === "hold" && (
        <Field label="Why is this on hold? (optional)">
          <TextArea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </Field>
      )}
      {error && <p role="alert" className="u2-form__error">{error}</p>}

      <div className="u2-form__actions">
        {mode === "edit" && (
          <>
            <Button variant="primary" loading={patch.isPending} onClick={() => (draft.trim() ? void run("edit", { message: draft }, "Message saved.") : setError("Message can't be empty."))}>Save</Button>
            <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
          </>
        )}
        {mode === "close" && (
          <>
            <Button variant="primary" loading={patch.isPending} onClick={() => void run("close", { closeMessage: draft }, t.ClosedAt ? "Note saved." : "Ticket closed.")}>{t.ClosedAt ? "Save note" : "Confirm Close"}</Button>
            <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
          </>
        )}
        {mode === "hold" && (
          <>
            <Button variant="primary" loading={patch.isPending} onClick={() => void run("hold", { holdReason: draft }, "Put on hold.")}>Confirm Hold</Button>
            <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
          </>
        )}
        {mode === "" && (
          <>
            <Button variant="ghost" onClick={() => { setDraft(t.Message); setError(""); setMode("edit"); }}>Edit</Button>
            {!t.ClosedAt ? (
              <>
                <Button variant="primary" onClick={() => { setDraft(t.CloseMessage || ""); setMode("close"); }}>Close</Button>
                {t.OnHold ? (
                  <Button variant="ghost" loading={patch.isPending} onClick={() => void run("unhold", undefined, "Resumed.")}>Resume</Button>
                ) : (
                  <Button variant="ghost" onClick={() => { setDraft(t.OnHoldReason || ""); setMode("hold"); }}>Hold</Button>
                )}
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => { setDraft(t.CloseMessage || ""); setMode("close"); }}>{t.CloseMessage ? "Edit note" : "Add note"}</Button>
                <Button variant="ghost" loading={patch.isPending} onClick={() => void run("reopen", undefined, "Reopened.")}>Reopen</Button>
              </>
            )}
          </>
        )}
      </div>

      <Field label={`Reply to ${label(t.SenderUserID)}`} hint="The sender reads this under My tickets.">
        <TextArea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} />
      </Field>
      <div className="u2-form__actions">
        <Button variant="primary" disabled={!replyText.trim()} disabledReason="Write the reply first." loading={reply.isPending} onClick={() => void sendReply()}>
          Send reply
        </Button>
      </div>

      <Field label="Add a note" hint="Internal. Never shown to the sender.">
        <TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="u2-form__actions">
        <Button variant="primary" disabled={!note.trim()} disabledReason="Write the note first." loading={patch.isPending && mode === ""} onClick={async () => { if (await run("note", { noteText: note }, "Note added.")) setNote(""); }}>
          Add note
        </Button>
      </div>
    </div>
  );
}

/** What the browser and the server recorded when the ticket was raised: the page, the screen, the browser and the build. Reported by the browser, so a hint and not proof. */
function ScreenDetails({ meta }: { meta: TicketMeta }) {
  const c = meta.client ?? {};
  const sv = meta.server ?? {};
  const rows: [string, string | undefined][] = [
    ["Page", c.page],
    ["Window", c.viewport ? `${c.viewport}${c.dpr ? ` at ${c.dpr}x` : ""}${c.screen ? `, screen ${c.screen}` : ""}` : undefined],
    ["Theme and UI", [c.theme, c.ui && `${c.ui} UI`].filter(Boolean).join(", ") || undefined],
    ["Language and time zone", [c.lang, c.tz].filter(Boolean).join(", ") || undefined],
    ["Connection", [c.net, c.online === false ? "offline" : undefined, c.touch ? "touch screen" : undefined].filter(Boolean).join(", ") || undefined],
    ["Browser", sv.userAgent],
    ["Version of the app", sv.build],
    ["Taken at", c.capturedAt ? (formatDateTime(c.capturedAt) as string) : undefined],
  ];
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  if (!shown.length) return null;
  return (
    <details className="u2-box u2-box--inner">
      <summary>Screen details</summary>
      <dl className="u2-ticketmeta">
        {shown.map(([k, v]) => (
          <div key={k}>
            <dt className="u2-muted">{k}</dt>
            <dd className="u2-prewrap">{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function UptimePanel() {
  const check = useUptimeCheck();
  const data = check.data;
  return (
    <section className="u2-box">
      <div className="u2-toolbar" style={{ flexWrap: "nowrap" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>Prototype Service Status</h2>
        </div>
        <Button variant="ghost" className="u2-toolbar__new" loading={check.isPending} onClick={() => check.mutate()}>
          Check Uptime
        </Button>
      </div>
      {check.error && <p role="alert" className="u2-form__error">{check.error.message}</p>}
      {data && (
        <div className="u2-rows">
          {data.results.map((r) => (
            <div key={r.name} className="u2-rowactions">
              <Badge kind={r.up ? "success" : "error"}>{r.up ? "UP" : "DOWN"}</Badge>
              <span>{r.name}</span>
              {!r.up && r.reason && <span className="u2-muted">— {r.reason}</span>}
            </div>
          ))}
          <span className="u2-muted">Checked at {new Date(data.checkedAt).toLocaleString()}.</span>
        </div>
      )}
    </section>
  );
}
