import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/ui2/queries/QueryProvider";
import "@/ui2/styles/tokens.css";
import "@/ui2/styles/base.css";
import "@/ui2/styles/utilities.css";
import "@/ui2/styles/shared.css";

// TKT-0630: trial redesign of the student page, built beside the current one. Never indexed.
export const metadata: Metadata = {
  title: "DivergenCIE",
  robots: { index: false, follow: false },
};

export default function V3Layout({ children }: { children: ReactNode }) {
  return (
    <div className="u2 u2-page">
      <QueryProvider>{children}</QueryProvider>
    </div>
  );
}
