"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, TriangleAlert } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { getImpersonatorInfo, logout, roleHomePath, setCurrentUser, setImpersonatorInfo } from "@/lib/client";
import { Button } from "@/ui2/components/Button";
import { useInstallApp } from "@/ui2/components/InstallApp";
import { MyTicketsSheet } from "@/ui2/components/MyTickets";
import { ReportIssueDialog } from "@/ui2/components/ReportIssue";
import type { SessionUser } from "@/ui2/components/RequireUser";
import { RowMenu } from "@/ui2/components/RowMenu";
import { ScreenshotFab } from "@/ui2/components/ScreenshotFab";
import { apiFetch } from "@/ui2/queries/client";
import { clearCaches } from "@/ui2/queries/persist";
import "./v3.css";

const never = () => () => {};
const useImpersonator = () => {
  const raw = useSyncExternalStore(never, () => JSON.stringify(getImpersonatorInfo()), () => "null");
  return JSON.parse(raw) as { userId: string; name: string } | null;
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).slice(0, 2).join("");

/** The top bar of the trial student page: logo, new ticket and tickets, menu, initials; the viewing-as strip under it. */
export function StudentShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const router = useRouter();
  const impersonator = useImpersonator();
  const install = useInstallApp();
  const [report, setReport] = useState<{ key: number; open: boolean; shot: string | null; meta?: Record<string, unknown> }>({ key: 0, open: false, shot: null });
  const [tickets, setTickets] = useState(false);
  const [stopping, setStopping] = useState(false);
  const openReport = (shot: string | null = null, meta?: Record<string, unknown>) => setReport((r) => ({ key: r.key + 1, open: true, shot, meta }));

  async function stop() {
    setStopping(true);
    try {
      const { user: admin } = await apiFetch<{ user: { UserType: string } }>("/api/impersonate", { method: "DELETE" });
      clearCaches(window.sessionStorage);
      setCurrentUser(admin);
      setImpersonatorInfo(null);
      router.push(roleHomePath(admin.UserType));
    } catch (e) {
      setStopping(false);
      toast.error(`Couldn't stop impersonating: ${e instanceof Error ? e.message : "try again"}`);
    }
  }
  function signOut() {
    clearCaches(window.sessionStorage);
    logout();
    router.push("/login");
  }

  return (
    <div className="v3">
      <div className="v3-top">
        <header className="v3-bar">
          <span className="v3-brand">
            <Image src="/ui2/logo/icon-64.webp" alt="" width={24} height={24} priority unoptimized />
            <span>Divergen<span className="v3-cie">CIE</span></span>
          </span>
          <span className="v3-bar__actions">
            <span className="v3-split" role="group" aria-label="Tickets">
              <Button size="sm" variant="ghost" data-tour="report" title="Report an Issue (new ticket)" aria-label="Report an Issue" onClick={() => openReport()}><Plus size={14} aria-hidden="true" /></Button>
              <Button size="sm" variant="ghost" aria-label="My tickets" onClick={() => setTickets(true)}>Tickets</Button>
            </span>
            <RowMenu label="Menu" trigger="Menu ▾" items={[...(install.available ? [{ label: "Install app", onSelect: () => void install.run() }] : []), { label: "Current dashboard", onSelect: () => router.push(roleHomePath(user.UserType)) }, { label: "Sign out", onSelect: signOut }]} />
            <span className="v3-avatar" aria-hidden="true">{initials(user.Name)}</span>
          </span>
        </header>
        {impersonator && (
          <div className="v3-imp" role="status">
            <TriangleAlert size={16} aria-hidden="true" />
            <span className="v3-imp__who">Viewing as <strong>{user.Name}</strong> ({user.UserType}), logged in by {impersonator.name}</span>
            <Button size="sm" variant="ghost" loading={stopping} onClick={() => void stop()}>Stop impersonating</Button>
          </div>
        )}
      </div>
      <main id="u2-main" className="v3-main">{children}</main>
      <ReportIssueDialog key={report.key} open={report.open} onOpenChange={(open) => setReport((r) => ({ ...r, open }))} shot={report.shot} meta={report.meta} />
      <MyTicketsSheet open={tickets} onOpenChange={setTickets} />
      <ScreenshotFab onCapture={(shot, meta) => openReport(shot, meta)} />
      {install.help}
    </div>
  );
}
