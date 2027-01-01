import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/ui2/queries/QueryProvider";
import "@/ui2/styles/tokens.css";
import "@/ui2/styles/base.css";
import "@/ui2/styles/utilities.css";
import "@/ui2/styles/shared.css";

// The student page (1 Jan 2027): what every student sees, in place of /v2/student and /dashboard/student. Its code is in ui2/features/student; /v3-dev, the admin-only trial, has its own copy. Never indexed.
export const metadata: Metadata = {
  title: "DivergenCIE",
  robots: { index: false, follow: false },
};

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="u2 u2-page">
      <QueryProvider>{children}</QueryProvider>
    </div>
  );
}
