"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button, LinkButton } from "@/ui2/components/Button";
import { Combobox } from "@/ui2/components/Combobox";
import { Field, TextArea, TextInput } from "@/ui2/components/Field";
import { Sheet } from "@/ui2/components/Sheet";
import { copyToClipboard } from "@/ui2/lib/clipboard";
import { useRegForms } from "@/ui2/queries/pipeline";
import { useServices } from "@/ui2/queries/services";
import { useUsers } from "@/ui2/queries/users";
import { buildTrialMessage } from "./pipelineLogic";

const DURATIONS = [{ value: "0.5", label: "30 Minutes" }, { value: "1", label: "1 Hour" }, { value: "1.5", label: "1.5 Hours" }];

/**
 * TKT-0607: the trial invitation staff send on WhatsApp, made in one go: who, subject, date and time. It saves nothing and needs no account,
 * slot or action from the student. Accounts and pending applications are offered so their name and number come filled in.
 */
export function TrialMessageMaker() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="primary" onClick={() => setOpen(true)}>Trial message</Button>
      {open && <MakerSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function MakerSheet({ onClose }: { onClose: () => void }) {
  const users = useUsers();
  const forms = useRegForms();
  const services = useServices();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("0.5");
  const [number, setNumber] = useState("");

  const people = new Map<string, string>();
  for (const u of users.data ?? []) if (u.Name && ["Student", "TrialAcc"].includes(u.UserType)) people.set(u.Name, u.WhatsAppNumber ?? "");
  for (const f of forms.data ?? []) if (f.Status === "Pending") people.set(f.Name, f.WhatsAppNumber ?? "");
  const subjects = [...new Set((services.data ?? []).filter((s) => s.Type === "Course").map((s) => [s.Course, s.SubjectName].filter(Boolean).join(" ") || s.Name))];

  const ready = name.trim() && subject && date && time;
  const message = ready ? buildTrialMessage({ studentName: name.trim(), serviceName: subject, slot: { Date: date, Time: time, Timezone: "Asia/Kolkata", Duration: duration } }) : "";
  const digits = number.replace(/\D/g, "");

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Trial message" subtitle="Nothing is saved. Times are Indian time."
      footer={
        <>
          <Button variant="ghost" disabled={!ready} onClick={() => void copyToClipboard(message).then(() => toast.success("Message copied."))}>Copy</Button>
          {ready && <LinkButton variant="primary" href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Open WhatsApp</LinkButton>}
        </>
      }>
      <Field label="Student">
        <Combobox allowCustom value={name} onChange={(v) => { setName(v); setNumber(people.get(v) ?? ""); }} options={[...people.keys()].map((n) => ({ value: n, label: n }))} placeholder="Pick or type a name" />
      </Field>
      <Field label="Subject">
        <Combobox allowCustom value={subject} onChange={setSubject} options={subjects.map((s) => ({ value: s, label: s }))} placeholder="Pick or type a subject" />
      </Field>
      <Field label="Date"><TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Time (IST)"><TextInput type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      <Field label="Duration"><Combobox value={duration} onChange={setDuration} options={DURATIONS} /></Field>
      <Field label="WhatsApp number (optional)"><TextInput inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
      {message && <Field label="Message"><TextArea rows={10} readOnly value={message} /></Field>}
    </Sheet>
  );
}
