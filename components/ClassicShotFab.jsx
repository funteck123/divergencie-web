"use client";

import { useRef, useState } from "react";
import { captureScreen, SKIP_ATTRIBUTE } from "@/ui2/lib/captureScreen";
import { collectTicketMeta } from "@/ui2/lib/ticketMeta";

// TKT-0485 follow-up (owner, 4 Dec 2026): the round camera that the new portal shows in the bottom-left corner, on the classic pages too.
// One tap takes a picture of the screen, then the same report box as the portal opens over the page in a frame (/v2/report), the way
// the whiteboard does it. Inline styles only: the classic pages do not load the portal's design tokens.
export default function ClassicShotFab() {
  const [busy, setBusy] = useState(false);
  const [frame, setFrame] = useState(false);
  const ref = useRef(null);

  async function take() {
    if (busy || frame) return;
    setBusy(true);
    const meta = { ...collectTicketMeta(), ui: "classic" };
    const shot = await captureScreen();
    setBusy(false);
    try { sessionStorage.setItem("u2.report", JSON.stringify({ shot, meta })); } catch { sessionStorage.removeItem("u2.report"); }
    setFrame(true);
    const onMsg = (e) => {
      if (e.origin === window.location.origin && e.data === "u2-report-closed") {
        setFrame(false);
        window.removeEventListener("message", onMsg);
        ref.current?.focus();
      }
    };
    window.addEventListener("message", onMsg);
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        {...{ [SKIP_ATTRIBUTE]: "" }}
        aria-label="Take a screenshot and report an issue"
        title="Screenshot and report an issue"
        disabled={busy}
        aria-busy={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void take()}
        style={{ position: "fixed", left: 12, bottom: 12, zIndex: 900, width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, color: "var(--navy)", background: "var(--bg-primary)", border: "1px solid rgba(0,0,0,0.25)", borderRadius: "50%", boxShadow: "0 2px 6px rgba(0,0,0,0.18)", cursor: busy ? "progress" : "pointer" }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      </button>
      {frame && (
        <iframe title="Report an Issue" src="/v2/report" {...{ [SKIP_ATTRIBUTE]: "" }} style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 1000, background: "white" }} />
      )}
    </>
  );
}
