"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { Pencil, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ClipboardEvent } from "react";
import { shrinkToDataUrl } from "@/ui2/lib/shrinkImage";
import { MAX_TITLE, TICKET_CATEGORIES } from "@/lib/ticketFields";
import { collectTicketMeta } from "@/ui2/lib/ticketMeta";
import { apiFetch } from "@/ui2/queries/client";
import { keys } from "@/ui2/queries/keys";
import type { Stroke } from "@/ui2/lib/annotate";
import { AnnotateImage, MAX_PAGES, blankPicture, composePicture } from "./AnnotateImage";
import { Button } from "./Button";
import { Field, TextArea, TextInput, useFieldControl } from "./Field";
import "./ConfirmDialog.css";
import "./ReportIssue.css";

/**
 * Raise a ticket from any screen (POST /api/tickets). The dialog is controlled so a menu item can open it.
 * `shot` is a screenshot already taken of the screen the person was on (the screenshot button) and `meta` the details recorded at that moment; without them
 * the dialog records the current page when the ticket is sent. A picture can also be added or pasted. The parent gives the dialog a new `key` each time
 * it opens, so every opening starts clean.
 */
export function ReportIssueDialog({ open, onOpenChange, shot = null, meta }: { open: boolean; onOpenChange: (open: boolean) => void; shot?: string | null; meta?: Record<string, unknown> }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [message, setMessage] = useState("");
  const [annotating, setAnnotating] = useState(false);
  // TKT-0572: the picture without marks and the marks themselves, for as long as `out` is still the picture being sent
  const [drawn, setDrawn] = useState<{ base: string; marks: Stroke[]; pages: number; out: string } | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [image, setImage] = useState<string | null>(shot);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [pictureLost, setPictureLost] = useState(false);
  const [asAdmin, setAsAdmin] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function addPicture(file: Blob | null | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file is not a picture.");
      return;
    }
    try {
      setImage(await shrinkToDataUrl(file));
      setError("");
    } catch {
      setError("That picture could not be read.");
    }
  }

  // the unmarked picture, marks and page count behind the picture now shown, if it was made here
  const again = drawn && drawn.out === image ? drawn : null;

  async function addBlankPage() {
    if (!image) {
      setImage(blankPicture());
      return;
    }
    const base = again?.base ?? image;
    const marks = again?.marks ?? [];
    const pages = (again?.pages ?? 0) + 1;
    try {
      const out = await composePicture(base, marks, pages);
      setImage(out);
      setDrawn({ base, marks, pages, out });
      setError("");
    } catch {
      setError("That picture could not be read.");
    }
  }

  function onPaste(e: ClipboardEvent) {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
    if (!item) return;
    e.preventDefault();
    void addPicture(item.getAsFile());
  }

  async function submit() {
    if (!message.trim() && !title.trim()) return;
    setState("sending");
    setError("");
    try {
      const res = await apiFetch<{ imageSaved?: boolean; asAdmin?: boolean }>("/api/tickets", { method: "POST", body: { title, category, message, attachmentUrl, image: image ?? undefined, meta: meta ?? collectTicketMeta() } });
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
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="u2-portal u2-dialog__overlay" />
        <DialogContent
          className="u2-portal u2-dialog u2-report"
          aria-describedby={undefined}
          onKeyDown={(e) => {
            // TKT-0626: Ctrl+Enter (Cmd+Enter on a Mac) sends, from any box in the window
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.repeat || annotating || state !== "idle") return;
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
                <TextArea rows={4} autoFocus value={message} onChange={(e) => setMessage(e.target.value)} onPaste={onPaste} />
              </Field>
              <div className="u2-report__pic">
                {image ? (
                  <>
                    <div className="u2-report__shot">
                      <button type="button" className="u2-report__open" aria-label="Draw on the picture" title="Draw on the picture" onClick={() => setAnnotating(true)}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from this browser, nothing for the image optimiser to do */}
                        <img className="u2-report__preview" src={image} alt={image === shot ? "Screenshot of the screen you were on" : "Picture to send with the ticket"} />
                      </button>
                      <button type="button" className="u2-report__corner u2-report__corner--draw" aria-label="Draw on it" title="Draw on it" onClick={() => setAnnotating(true)}>
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                      <button type="button" className="u2-report__corner u2-report__corner--remove" aria-label="Remove picture" title="Remove picture" onClick={() => setImage(null)}>
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>
                    Add a picture
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={(again?.pages ?? 0) >= MAX_PAGES} onClick={() => void addBlankPage()}>
                  Add blank page
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    void addPicture(e.target.files?.[0]);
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
          {annotating && image && (
            <AnnotateImage src={again?.base ?? image} marks={again?.marks} pages={again?.pages} onSave={(out, marks) => { setImage(out); setDrawn({ base: again?.base ?? image, marks, pages: again?.pages ?? 0, out }); }} onClose={() => setAnnotating(false)} />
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
