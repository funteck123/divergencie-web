"use client";

import { useState } from "react";
import { ReportIssueDialog } from "@/ui2/components/ReportIssue";

/**
 * The report box on its own, for a page that is not part of the app (the whiteboard). That page puts the picture and the page details in
 * sessionStorage, shows this in a frame over itself, and takes the frame away when told the box has closed.
 */
function handedOver(): { shot: string | null; meta?: Record<string, unknown> } {
  if (typeof window === "undefined") return { shot: null };
  try {
    const raw = window.sessionStorage.getItem("u2.report");
    const got = raw ? (JSON.parse(raw) as { shot?: string; meta?: Record<string, unknown> }) : {};
    return { shot: got.shot ?? null, meta: got.meta };
  } catch {
    return { shot: null };
  }
}

export default function ReportPage() {
  const [data] = useState(handedOver);
  function done() {
    try { window.sessionStorage.removeItem("u2.report"); } catch { /* nothing kept, nothing to clear */ }
    if (window.parent !== window) window.parent.postMessage("u2-report-closed", window.location.origin);
    else window.history.back();
  }
  return <ReportIssueDialog open onOpenChange={(o) => !o && done()} shot={data.shot} meta={data.meta} />;
}
