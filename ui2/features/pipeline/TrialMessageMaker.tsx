"use client";

import { GuideButton } from "@/ui2/features/guides/GuideButton";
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
import { TIMEZONE_GROUPS, convertScheduleDateTime, normalizeTimezone } from "@/lib/timezones";
import { buildTrialMessage } from "./pipelineLogic";

const OUR_ZONES = [{ value: "Asia/Kolkata", label: "Indian time (IST)" }, { value: "Europe/London", label: "UK time" }];
const ALL_ZONES = TIMEZONE_GROUPS.flatMap((g) => g.options);
const DURATIONS = [{ value: "0.5", label: "30 Minutes" }, { value: "1", label: "1 Hour" }, { value: "1.5", label: "1.5 Hours" }];

/**
 * TKT-0607: the trial invitation staff send on WhatsApp, made in one go: who, subject, date and time, shown in our time, the student's time or both. It saves nothing and needs no account,
 * slot or action from the student. Accounts and pending applications are offered so their name and number come filled in.
 */
export function TrialMessageMaker() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="primary" onClick={() => setOpen(true)}>Trial message</Button>
      <GuideButton guide="trial-message" title="Making the trial message" />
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
  const [ourZone, setOurZone] = useState("Asia/Kolkata");
  const [theirZone, setTheirZone] = useState("");
  const [show, setShow] = useState({ ours: true, theirs: true });

  const people = new Map<string, { number: string; zone: string }>();
  for (const u of users.data ?? []) if (u.Name && ["Student", "TrialAcc"].includes(u.UserType)) people.set(u.Name, { number: u.WhatsAppNumber ?? "", zone: u.Timezone ? normalizeTimezone(u.Timezone) : "" });
  for (const f of forms.data ?? []) if (f.Status === "Pending") people.set(f.Name, { number: f.WhatsAppNumber ?? "", zone: "" });
  const subjects = [...new Set((services.data ?? []).filter((s) => s.Type === "Course").map((s) => [s.Course, s.SubjectName].filter(Boolean).join(" ") || s.Name))];

  const filled = name.trim() && subject && date && time;
  const ready = filled && (show.ours || theirZone);
  let message = "";
  if (ready) {
    // The time is typed in our zone. With ours switched off, the whole message moves to the student's day and time.
    const slot = show.ours
      ? { Date: date, Time: time, Timezone: ourZone, Duration: duration }
      : (() => { const t = convertScheduleDateTime(date, time, ourZone, theirZone) as { date: string; time: string }; return { Date: t.date, Time: t.time, Timezone: theirZone, Duration: duration }; })();
    message = buildTrialMessage({ studentName: name.trim(), serviceName: subject, slot, also: show.ours && show.theirs ? theirZone : "" });
  }
  const digits = number.replace(/\D/g, "");

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Trial message" subtitle="Nothing is saved."
      footer={
        <>
          <Button variant="ghost" disabled={!ready} onClick={() => void copyToClipboard(message).then(() => toast.success("Message copied."))}>Copy</Button>
          {ready && <LinkButton variant="primary" href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Open WhatsApp</LinkButton>}
        </>
      }>
      <Field label="Student">
        <Combobox allowCustom value={name} onChange={(v) => { setName(v); setNumber(people.get(v)?.number ?? ""); setTheirZone(people.get(v)?.zone ?? ""); }} options={[...people.keys()].map((n) => ({ value: n, label: n }))} placeholder="Pick or type a name" />
      </Field>
      <Field label="Subject">
        <Combobox allowCustom value={subject} onChange={setSubject} options={subjects.map((s) => ({ value: s, label: s }))} placeholder="Pick or type a subject" />
      </Field>
      <Field label="Date"><TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Our time zone"><Combobox value={ourZone} onChange={setOurZone} options={OUR_ZONES} /></Field>
      <Field label={ourZone === "Europe/London" ? "Time (UK)" : "Time (IST)"}><TextInput type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      <Field label="Student's time zone"><Combobox value={theirZone} onChange={setTheirZone} options={ALL_ZONES} placeholder="Not chosen" /></Field>
      <div className="u2-rowactions" role="group" aria-label="Times in the message">
        {(["ours", "theirs"] as const).map((k) => (
          <label key={k}>
            <input type="checkbox" checked={show[k]} disabled={show[k] && !show[k === "ours" ? "theirs" : "ours"]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{" "}
            {k === "ours" ? "Show our time" : "Show student's time"}
          </label>
        ))}
      </div>
      <Field label="Duration"><Combobox value={duration} onChange={setDuration} options={DURATIONS} /></Field>
      <Field label="WhatsApp number (optional)"><TextInput inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
      {message && <Field label="Message"><TextArea rows={10} readOnly value={message} /></Field>}
    </Sheet>
  );
}
