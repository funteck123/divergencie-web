"use client";

import { DialogContent } from "@/ui2/components/DialogContent";
import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { placeCard, ringFor, type Box } from "@/ui2/lib/tourLayout";
import { Button } from "./Button";
import "./GuideTour.css";

export interface TourStep { target: string; title: string; text: string }

const same = (a: object | null, b: object | null) => JSON.stringify(a) === JSON.stringify(b);
const visible = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0) ?? null;

/**
 * A guide that floats above the real page: it dims the screen, rings one part and says what it does. It changes nothing and sends nothing.
 * A step whose part is not on this screen is left out. Mount it to open it; Back, Next, the arrow keys, Escape and Close all work.
 */
export function GuideTour({ steps, onClose }: { steps: readonly TourStep[]; onClose: () => void }) {
  const [shown] = useState(() => steps.filter((s) => visible(s.target)));
  const [i, setI] = useState(0);
  const [ring, setRing] = useState<Box | null>(null);
  const [card, setCard] = useState<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const step = shown[i];
  const last = i === shown.length - 1;

  // The ring and the note are worked out together from what is on the screen now, so one can never be placed against an older position of the other.
  const measure = useCallback(() => {
    const el = step ? visible(step.target) : null;
    const view = { w: window.innerWidth, h: window.innerHeight };
    const next = el ? ringFor(el.getBoundingClientRect(), view) : null;
    setRing((old) => (same(old, next) ? old : next));
    if (!card) return;
    const c = card.getBoundingClientRect();
    const at = placeCard({ ring: next, card: { w: c.width, h: c.height }, view });
    setPos((old) => (same(old, at) ? old : at));
  }, [step, card]);

  // Bring the part just under the pinned bar when a step opens. Scrolling by hand afterwards is never fought: the ring and note follow.
  useLayoutEffect(() => {
    const el = step ? visible(step.target) : null;
    if (el && !el.closest("header")) {
      const r = el.getBoundingClientRect();
      if (r.top < 90 || r.top + Math.min(r.height, 220) > window.innerHeight - 24) window.scrollTo({ top: r.top + window.scrollY - 100, behavior: "auto" });
    }
  }, [step]);

  // Also checked a few times a second while open: cards fill in as data arrives, which moves them without any scroll or resize.
  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    const again = window.setInterval(measure, 200);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(frame); window.clearInterval(again); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [measure]);

  if (!step) return null;
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={ring ? "u2-portal u2-tour__catch" : "u2-portal u2-tour__catch u2-tour__catch--dim"} />
        {ring && <div className="u2-portal u2-tour__ring" aria-hidden="true" style={{ left: ring.x, top: ring.y, width: ring.w, height: ring.h }} />}
        <DialogContent
          ref={setCard}
          className="u2-portal u2-tour__card"
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, opacity: 0 }}
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" && !last) setI(i + 1);
            if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
          }}
        >
          <span className="u2-muted" aria-live="polite">{i + 1} of {shown.length}</span>
          <Dialog.Title className="u2-tour__title">{step.title}</Dialog.Title>
          <Dialog.Description className="u2-tour__text">{step.text}</Dialog.Description>
          <div className="u2-tour__actions">
            <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
            <span className="u2-tour__spacer" />
            <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Back</Button>
            <Button size="sm" variant="primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? "Done" : "Next"}</Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
