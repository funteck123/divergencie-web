import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/ui2/styles/tokens.css";
import "@/ui2/styles/base.css";
import "@/ui2/styles/utilities.css";
import "@/ui2/styles/shared.css";
import "./docs.css";

export const metadata: Metadata = { title: { default: "How-to guides | DivergenCIE", template: "%s | DivergenCIE how-to" } };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <div className="u2 u2-page u2-docs">{children}</div>;
}
