"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui2/components/Button";
import { ConfirmDialog } from "@/ui2/components/ConfirmDialog";
import { CheckField, Field, TextArea, TextInput } from "@/ui2/components/Field";
import { Skeleton } from "@/ui2/components/Skeleton";
import { useAnnouncements, useRemoveAnnouncement, useSendAnnouncement } from "@/ui2/queries/announcements";
import type { AnnouncementRecord } from "@/ui2/queries/types";
import "@/ui2/features/accounts/accounts.css";
import "./announcements.css";

const ROLES = ["Student", "Teacher", "Staff", "Parent", "Ambassador", "Trial", "Interview"];
type Kind = AnnouncementRecord["Audience"]["kind"];
const KINDS: { kind: Kind; label: string; hint?: string }[] = [
  { kind: "all", label: "Everyone" },
  { kind: "roles", label: "By role" },
  { kind: "batches", label: "By batch", hint: "Batch names as on the account, separated by commas. Example: B14, B8" },
  { kind: "services", label: "By service", hint: "Service ids separated by commas. Example: SVC-0001" },
  { kind: "people", label: "Named people", hint: "Account ids separated by commas. Example: STU-0002, TCH-0003" },
];
const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

/** TKT-0439: Management sends one announcement in the fixed format and sees what was sent. Nobody else can. */
export function AnnouncementsManager() {
  return (
    <>
      <section className="u2-box">
        <h2>Send an announcement</h2>
        <p className="u2-muted">The wording is built in one fixed format: greeting, what changed, from, to, first affected date, who is affected, contact, sign-off.</p>
        <AnnouncementForm />
      </section>
      <section className="u2-box">
        <h2>Sent announcements</h2>
        <SentList />
      </section>
    </>
  );
}

function AnnouncementForm() {
  const send = useSendAnnouncement();
  const empty = { title: "", whatChanged: "", from: "", to: "", firstDate: "", contact: "" };
  const [f, setF] = useState(empty);
  const [kind, setKind] = useState<Kind>("all");
  const [roles, setRoles] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(""); };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const values = kind === "all" ? [] : kind === "roles" ? roles : split(text);
      const a = await send.mutateAsync({ ...f, audience: { kind, values } });
      toast.success(`Sent ${a.AnnouncementID}.`);
      setF(empty); setRoles([]); setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    }
  }
  const hint = KINDS.find((k) => k.kind === kind)?.hint;
  return (
    <form onSubmit={submit} className="u2-form" aria-label="Send an announcement">
      <Field label="Title"><TextInput value={f.title} maxLength={120} onChange={set("title")} placeholder="ICT B14 weekend classes move one hour later" /></Field>
      <Field label="What changed"><TextArea value={f.whatChanged} maxLength={1500} rows={3} onChange={set("whatChanged")} /></Field>
      <Field label="From (optional)"><TextInput value={f.from} maxLength={120} onChange={set("from")} placeholder="Sat and Sun 21:30 IST" /></Field>
      <Field label="To (optional)"><TextInput value={f.to} maxLength={120} onChange={set("to")} placeholder="Sat and Sun 22:30 IST" /></Field>
      <Field label="First affected date (optional)"><TextInput value={f.firstDate} maxLength={120} onChange={set("firstDate")} placeholder="Sat 28 Nov 2026" /></Field>
      <Field label="Contact (optional)" hint="Left empty, it reads: the DivergenCIE office"><TextInput value={f.contact} maxLength={160} onChange={set("contact")} /></Field>
      <Field label="Who is it for">
        <div className="u2-checks" role="radiogroup" aria-label="Who is it for">
          {KINDS.map((k) => (
            <label key={k.kind} className="u2-pill"><input type="radio" name="aud" checked={kind === k.kind} onChange={() => { setKind(k.kind); setError(""); }} /> {k.label}</label>
          ))}
        </div>
      </Field>
      {kind === "roles" && (
        <div className="u2-checks">{ROLES.map((r) => <CheckField key={r} label={r} checked={roles.includes(r)} onChange={(on) => setRoles(on ? [...roles, r] : roles.filter((x) => x !== r))} />)}</div>
      )}
      {(kind === "batches" || kind === "services" || kind === "people") && (
        <Field label="Which ones" hint={hint}><TextInput value={text} onChange={(e) => { setText(e.target.value); setError(""); }} /></Field>
      )}
      {error && <p role="alert" className="u2-form__error">{error}</p>}
      <div className="u2-form__actions"><Button type="submit" variant="primary" loading={send.isPending}>Send announcement</Button></div>
    </form>
  );
}

function SentList() {
  const q = useAnnouncements();
  const remove = useRemoveAnnouncement();
  const [gone, setGone] = useState<AnnouncementRecord | null>(null);
  if (q.error) return <p role="alert" className="u2-errorbox">Could not load the announcements: {q.error.message}</p>;
  if (!q.data) return <Skeleton height={80} />;
  return (
    <>
      {q.data.length === 0 && <p className="u2-muted">Nothing sent yet.</p>}
      <div className="u2-ann">
        {q.data.map((a) => (
          <article key={a.AnnouncementID} className="u2-ann__item" aria-label={a.Title}>
            <header className="u2-ann__head">
              <h3>{a.AnnouncementID}: {a.Title}</h3>
              <Button size="sm" variant="danger" onClick={() => setGone(a)}>Remove</Button>
            </header>
            <p className="u2-ann__body">{a.Body}</p>
          </article>
        ))}
      </div>
      <ConfirmDialog
        open={!!gone}
        onOpenChange={(o) => !o && setGone(null)}
        title="Remove this announcement?"
        description={gone ? `"${gone.Title}" disappears from everyone's Notifications. This cannot be undone.` : ""}
        confirmLabel="Remove"
        danger
        onConfirm={async () => { if (!gone) return; await remove.mutateAsync(gone.AnnouncementID); toast.success(`Removed ${gone.AnnouncementID}.`); setGone(null); }}
      />
    </>
  );
}
