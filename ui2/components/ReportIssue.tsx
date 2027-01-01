"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { Pencil, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ClipboardEvent } from "react";
import { shrinkToDataUrl } from "@/ui2/lib/shrinkImage";
import { MAX_PICTURES, MAX_TITLE, TICKET_CATEGORIES } from "@/lib/ticketFields";
import { collectTicketMeta } from "@/ui2/lib/ticketMeta";
import { apiFetch } from "@/ui2/queries/client";
import { keys } from "@/ui2/queries/keys";
import type { Stroke } from "@/ui2/lib/annotate";
import { AnnotateImage, blankPicture } from "./AnnotateImage";
import { Button } from "./Button";
import { ConfirmDialog } from "./ConfirmDialog";
import { Field, TextArea, TextInput, useFieldControl } from "./Field";
import "./ConfirmDialog.css";
import "./ReportIssue.css";

interface Picture { key: number; src: string; base: string; marks: Stroke[] }

/**
 * Raise a ticket from any screen (POST /api/tickets). The dialog is controlled so a menu item can open it.
 * `shot` is a screenshot already taken of the screen the person was on (the screenshot button) and `meta` the details recorded at that moment; without them
 * the dialog records the current page when the ticket is sent. Up to MAX_PICTURES separate pictures can be chosen, pasted anywhere in the window, or started blank. The parent gives the dialog a new `key` each time
 * it opens, so every opening starts clean.
 */
export function ReportIssueDialog({ open, onOpenChange, shot = null, meta }: { open: boolean; onOpenChange: (open: boolean) => void; shot?: string | null; meta?: Record<string, unknown> }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [message, setMessage] = useState("");
  // the picture being drawn on, by position
  const [annotating, setAnnotating] = useState<number | null>(null);
  const [asking, setAsking] = useState(false); // "discard this ticket?"
  const [attachmentUrl, setAttachmentUrl] = useState("");
  // TKT-0572: each picture keeps its unmarked self and its marks, so marks can still be rubbed out
  const [pictures, setPictures] = useState<Picture[]>(() => (shot ? [{ key: 0, src: shot, base: shot, marks: [] }] : []));
  const nextKey = useRef(1);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [pictureLost, setPictureLost] = useState(false);
  const [asAdmin, setAsAdmin] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  function add(src: string) {
    const key = nextKey.current++;
    setPictures((list) => (list.length >= MAX_PICTURES ? list : [...list, { key, src, base: src, marks: [] }]));
  }

  async function addFiles(files: readonly (File | null | undefined)[]) {
    const chosen = files.filter((f): f is File => !!f);
    if (!chosen.length) return;
    const pictureFiles = chosen.filter((f) => f.type.startsWith("image/"));
    const room = MAX_PICTURES - pictures.length;
    setError(pictureFiles.length < chosen.length ? "That file is not a picture." : pictureFiles.length > room ? `Up to ${MAX_PICTURES} pictures on one ticket.` : "");
    for (const file of pictureFiles.slice(0, Math.max(0, room))) {
      try {
        add(await shrinkToDataUrl(file));
      } catch {
        setError("That picture could not be read.");
      }
    }
  }

  function onPaste(e: ClipboardEvent) {
    if (annotating !== null || state !== "idle") return;
    const items = Array.from(e.clipboardData.items).filter((i) => i.type.startsWith("image/"));
    if (!items.length) return; // text pastes as usual
    e.preventDefault();
    void addFiles(items.map((i) => i.getAsFile()));
  }

  // something typed or attached that closing would throw away
  const unsent = state === "idle" && (pictures.length > 0 || !!(title.trim() || message.trim() || attachmentUrl.trim()));

  async function submit() {
    if (!message.trim() && !title.trim()) return;
    // the host refuses a request over about 4.5 MB
    if (pictures.reduce((n, p) => n + p.src.length, 0) > 4_000_000) {
      setError("The pictures are too large together. Remove one.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const res = await apiFetch<{ imageSaved?: boolean; asAdmin?: boolean }>("/api/tickets", { method: "POST", body: { title, category, message, attachmentUrl, images: pictures.length ? pictures.map((p) => p.src) : undefined, meta: meta ?? collectTicketMeta() } });
      setPictureLost(res.imageSaved === false);
      setAsAdmin(res.asAdmin === true);
      setState("sent");
      void qc.invalidateQueries({ queryKey: keys.myTickets });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
      setState("idle");
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        // Cancel and Esc ask first when there is something to lose
        if (!next && unsent) setAsking(true);
        else if (state !== "sending") onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="u2-portal u2-dialog__overlay" />
        <DialogContent
          className="u2-portal u2-dialog u2-report"
          aria-describedby={undefined}
          onPaste={onPaste}
          // a click outside asks first when there is something to lose, and does nothing while sending
          onPointerDownOutside={() => { if (unsent) setAsking(true); }}
          onInteractOutside={(e) => {
            if (state === "sending" || unsent) e.preventDefault();
          }}
          onKeyDown={(e) => {
            // TKT-0626: Ctrl+Enter (Cmd+Enter on a Mac) sends, from any box in the window
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.repeat || annotating !== null || asking || state !== "idle") return;
            e.preventDefault();
            void submit();
          }}
        >
          <Dialog.Title className="u2-dialog__title">Report an Issue</Dialog.Title>
          {state === "sent" ? (
            <>
              <p className="u2-dialog__body" role="status">
                {pictureLost ? "Sent, but the picture could not be saved. Please say so in a reply." : "Sent. Thanks, we'll take a look."} {asAdmin ? "It was raised under your admin account, so this account cannot see it." : "You can follow the answer under My tickets."}
              </p>
              <div className="u2-dialog__actions">
                <Dialog.Close asChild>
                  <Button variant="primary">Close</Button>
                </Dialog.Close>
              </div>
            </>
          ) : (
            <>
              <Field label="Title">
                <TextInput value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} />
              </Field>
              <Field label="Category">
                <CategorySelect value={category} onChange={setCategory} />
              </Field>
              <Field label="What went wrong?">
                <TextArea rows={4} autoFocus value={message} onChange={(e) => setMessage(e.target.value)} />
              </Field>
              {pictures.length > 0 && (
                <div className="u2-report__shots">
                  {pictures.map((p, i) => {
                    const nth = pictures.length > 1 ? ` ${i + 1}` : "";
                    const remove = () => setPictures((list) => list.filter((x) => x.key !== p.key));
                    return (
                      <div key={p.key} className="u2-report__shot">
                        <button type="button" className="u2-report__open" aria-label={`Draw on the picture${nth}`} title="Draw on the picture" onClick={() => setAnnotating(i)}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from this browser, nothing for the image optimiser to do */}
                          <img className="u2-report__preview" src={p.src} alt={p.src === shot ? "Screenshot of the screen you were on" : `Picture${nth} to send with the ticket`} />
                        </button>
                        <button type="button" className="u2-report__corner u2-report__corner--draw" aria-label={`Draw on it${nth}`} title="Draw on it" onClick={() => setAnnotating(i)}>
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button type="button" className="u2-report__corner u2-report__corner--remove" aria-label={`Remove picture${nth}`} title="Remove picture" onClick={remove}>
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="u2-report__pic">
                <Button size="sm" variant="secondary" disabled={pictures.length >= MAX_PICTURES} disabledReason={`Up to ${MAX_PICTURES} pictures.`} onClick={() => fileInput.current?.click()}>
                  Add pictures
                </Button>
                <Button size="sm" variant="ghost" disabled={pictures.length >= MAX_PICTURES} disabledReason={`Up to ${MAX_PICTURES} pictures.`} onClick={() => add(blankPicture())}>
                  Add blank page
                </Button>
                <span className="u2-muted">or paste (Ctrl+V)</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    void addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </div>
              <Field label="Attachment URL">
                <TextInput value={attachmentUrl} onChange={(e) => setAttachmentUrl(e.target.value)} />
              </Field>
              {error && <p role="alert" className="u2-dialog__error">{error}</p>}
              <div className="u2-dialog__actions">
                <Dialog.Close asChild>
                  <Button variant="ghost">Cancel</Button>
                </Dialog.Close>
                <Button variant="primary" loading={state === "sending"} disabled={!message.trim() && !title.trim()} disabledReason="Add a title or say what went wrong." onClick={() => void submit()}>
                  Send
                </Button>
              </div>
            </>
          )}
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title="Discard this ticket?"
            description="It has not been sent. What you wrote and any pictures will be lost."
            cancelLabel="Keep editing"
            confirmLabel="Discard"
            danger
            onConfirm={() => onOpenChange(false)}
          />
          {annotating !== null && pictures[annotating] && (
            <AnnotateImage
              src={pictures[annotating].base}
              marks={pictures[annotating].marks}
              onSave={(src, marks) => setPictures((list) => list.map((p, i) => (i === annotating ? { ...p, src, marks } : p)))}
              onClose={() => setAnnotating(null)}
            />
          )}
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The Field's label is wired to this select. */
function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select {...useFieldControl()} className="u2-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {TICKET_CATEGORIES.map((c) => (
        <option key={c} value={c}>{c}</option>
      ))}
    </select>
  );
}
