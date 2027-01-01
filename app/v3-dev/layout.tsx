import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession } from "@/lib/session";
import { QueryProvider } from "@/ui2/queries/QueryProvider";
import "@/ui2/styles/tokens.css";
import "@/ui2/styles/base.css";
import "@/ui2/styles/utilities.css";
import "@/ui2/styles/shared.css";

// The trial copy of the student page (TKT-0630). Only an admin who is viewing as a student gets in; students use /v3. Never indexed.
export const metadata: Metadata = {
  title: "DivergenCIE",
  robots: { index: false, follow: false },
};

export default async function V3DevLayout({ children }: { children: ReactNode }) {
  const session = getSession({ cookies: await cookies(), headers: await headers() });
  if (!session) redirect("/login");
  if (!session.impersonatorUserId) redirect("/student"); // the signed cookie says an admin is viewing as this account
  return (
    <div className="u2 u2-page">
      <QueryProvider>{children}</QueryProvider>
    </div>
  );
}
