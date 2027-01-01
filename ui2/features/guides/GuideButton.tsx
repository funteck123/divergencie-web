"use client";

import { useState } from "react";
import { Button } from "@/ui2/components/Button";
import { Sheet } from "@/ui2/components/Sheet";
import "./guides.css";

/** A small button that plays a guide video without leaving the page. */
export function GuideButton({ guide, title }: { guide: "payment" | "trial-message"; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" className="u2-guidebtn" aria-label={`Watch: ${title}`} onClick={() => setOpen(true)}>▶ Guide</Button>
      <Sheet wide open={open} onOpenChange={setOpen} title={title}>
        <video className="u2-guidevideo" src={`/api/guides/${guide}`} controls autoPlay playsInline />
      </Sheet>
    </>
  );
}
