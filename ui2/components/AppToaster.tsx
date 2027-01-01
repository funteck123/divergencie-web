"use client";

import type { CSSProperties } from "react";
import { Toaster } from "sonner";

// Sonner's default "rich" colours fail WCAG contrast (white on mid green and red). Same look, readable text.
const style = {
  "--border-radius": "var(--u2-radius)",
  "--width": "min(420px, calc(100vw - 32px))",
  "--success-bg": "var(--u2-color-success-bg)", "--success-text": "var(--u2-color-on-success-bg)", "--success-border": "var(--u2-color-success)",
  "--error-bg": "var(--u2-color-error-bg)", "--error-text": "var(--u2-color-on-error-bg)", "--error-border": "var(--u2-color-error)",
  "--info-bg": "var(--u2-color-info-bg)", "--info-text": "var(--u2-color-on-info-bg)", "--info-border": "var(--u2-color-info)",
  "--warning-bg": "var(--u2-color-warning-bg)", "--warning-text": "var(--u2-color-on-warning-bg)", "--warning-border": "var(--u2-color-warning)",
} as CSSProperties;

/** The one toaster of the new UI. Messages show large in the middle of the screen (owner, 1 Jan 2027). */
export function AppToaster() {
  return <Toaster position="bottom-center" offset={{ bottom: "45dvh" }} mobileOffset={{ bottom: "45dvh", left: 16, right: 16 }} richColors closeButton style={style} toastOptions={{ className: "u2-toast" }} />;
}
