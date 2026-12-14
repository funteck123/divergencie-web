"use client";

import { ScrollIndicator } from "./ScrollIndicator";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEdgeScroll } from "./useEdgeScroll";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { clearCaches } from "@/ui2/queries/persist";
import { getImpersonatorInfo, logout, roleHomePath, setCurrentUser, setImpersonatorInfo } from "@/lib/client";
import { useMediaQuery } from "@/ui2/lib/useMediaQuery";
import { apiFetch } from "@/ui2/queries/client";
import { Button } from "./Button";
import { useInstallApp } from "./InstallApp";
import { MyTicketsSheet } from "./MyTickets";
import dynamic from "next/dynamic";
import { ReportIssueDialog } from "./ReportIssue";
import { Sheet } from "./Sheet";

// TKT-0520: the Management ticket list opens in a side panel from the top bar; loaded only when first opened.
const TicketsView = dynamic(() => import("@/ui2/features/tickets/TicketsView").then((m) => m.TicketsView), { ssr: false });
import { RowMenu, type RowMenuItem } from "./RowMenu";
import { ScreenshotFab } from "./ScreenshotFab";
import type { SessionUser } from "./RequireUser";
import styles from "./AppShell.module.css";

export interface ShellTab {
  href: string;
  label: string;
}

const subscribeNever = () => () => {};
/** Who is really signed in when an admin is "logging in as" this account (kept in this browser, set by the classic and new Log in as). */
const useImpersonator = () => {
  const raw = useSyncExternalStore(subscribeNever, () => JSON.stringify(getImpersonatorInfo()), () => "null");
  return JSON.parse(raw) as { userId: string; name: string } | null;
};

/**
 * Two-tier shell (sketch 1A): the pinned top bar (white, 23 Nov 2026: the bar is white and the tab row navy) with the logo, the person, Report an Issue, My tickets, Install app and Sign out
 * (no switch back to the old UI: it was discontinued on 17 Nov 2026); the optional second tier holds the section tabs. On a phone the actions fold
 * into one menu. An admin viewing as someone else always sees the amber banner with Stop impersonating.
 */
const SIDE_PAGES = ["/v2/syllabus", "/v2/question-solver", "/v2/study-resources", "/v2/study-resources-dev", "/v2/documentation", "/v2/recordings", "/v2/resources"];

export function AppShell({ user, tabs, children }: { user: SessionUser; tabs?: readonly ShellTab[]; children: ReactNode }) {
  // TKT-0484: when the section tabs need two lines (a narrow window), sticky bars below them must start under the real height of the tab bar.
  const tabsRef = useRef<HTMLElement | null>(null);
  useEdgeScroll(tabsRef);
  const [tabsHeight, setTabsHeight] = useState(53);
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const read = () => setTabsHeight(Math.round(el.getBoundingClientRect().height) || 53);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabs]);
  const router = useRouter();
  const pathname = usePathname();
  // the open tab is brought into view when the page opens, so it is never the one cut off at the edge (TKT-0485)
  useEffect(() => { tabsRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, [pathname, tabs]);
  const phone = useMediaQuery("(max-width: 639px)");
  const impersonator = useImpersonator();
  const install = useInstallApp();
  const [stopping, setStopping] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportKey, setReportKey] = useState(0); // a new key per opening: the report dialog starts clean every time
  const [reportShot, setReportShot] = useState<string | null>(null);
  const [reportMeta, setReportMeta] = useState<Record<string, unknown> | undefined>(undefined);
  const [myTickets, setMyTickets] = useState(false);
  const [ticketPanel, setTicketPanel] = useState(false);
  /** Open the report dialog, empty (from a button) or ready with a screenshot and the details taken when the screenshot button was pressed. */
  function openReport(shot: string | null = null, meta?: Record<string, unknown>) {
    setReportShot(shot);
    setReportMeta(meta);
    setReportKey((k) => k + 1);
    setReporting(true);
  }

  async function stopImpersonating() {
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
  const signOut = () => {
    clearCaches(window.sessionStorage); // TKT-0479: nothing of this account stays on the device
    logout();
    router.push("/login");
  };

  // Management reads every ticket on its Tickets tab, which includes the ones it filed, so My tickets would only repeat a part of that page (23 Nov 2026).
  // Every other role has no tickets page, so My tickets stays for them: it is where the replies are read.
  const admin = user.UserType === "Management";
  const menu: RowMenuItem[] = [
    { label: "Report an Issue", onSelect: () => openReport() },
    ...(admin ? [] : [{ label: "My tickets", onSelect: () => setMyTickets(true) }]),
    ...(install.available ? [{ label: "Install app", onSelect: () => void install.run() }] : []),
    { label: "Sign out", onSelect: signOut },
  ];

  return (
    <>
      <ScrollIndicator />
      {/* Not while impersonating (TKT-0360): focused, it sits on top of the amber banner and hides its message. Everyone else keeps it. */}
      {!impersonator && (
        <a className="u2-skip" href="#u2-main">
          Skip to content
        </a>
      )}
      {impersonator && (
        <div className={styles.imp} role="status">
          <span>
            Viewing as <strong>{user.Name}</strong> ({user.UserType}), logged in by {impersonator.name}, not this account&apos;s own password.
          </span>
          <Button size="sm" variant="ghost" onDark loading={stopping} onClick={() => void stopImpersonating()}>
            Stop impersonating
          </Button>
        </div>
      )}
      <header className={styles.bar} style={impersonator ? { top: 0 } : undefined}>
        <div className={styles.brand}>
          {/* Design A: the icon and the name as text, with CIE in gold, in place of the stacked logo that was made for a dark bar. */}
          <Image src="/ui2/logo/icon-64.webp" alt="" width={36} height={36} priority unoptimized />
          <span className={styles.wordmark}>
            Divergen<span className={styles.cie}>CIE</span>
            <span className="u2-visually-hidden"> Coaching</span>
          </span>
        </div>
        <div className={styles.who}>
          <span className={styles.name}>{user.Name}</span>
          <span className={styles.type}>{user.UserType}</span>
        </div>
        <div className={styles.actions}>
          {phone && admin ? (
            <>
              {/* Management on a phone: two buttons of one height in a row, no menu. */}
              <span className={styles.split} role="group" aria-label="Tickets">
                <Button variant="ghost" size="sm" data-tour="report" title="Report an Issue (new ticket)" aria-label="Report an Issue" onClick={() => openReport()}>
                  +
                </Button>
                <Button variant="ghost" size="sm" title="Open the tickets panel" onClick={() => setTicketPanel(true)}>
                  Tickets
                </Button>
              </span>
              <Button variant="ghost" size="sm" onClick={signOut}>
                Sign out
              </Button>
            </>
          ) : phone ? (
            <>
              {/* One tap, not two (TKT-0329): reporting a problem must not hide inside the menu. TKT-0537: the same [ + | Tickets ] control as the admin. */}
              <span className={styles.split} role="group" aria-label="Tickets">
                <Button variant="ghost" size="sm" data-tour="report" title="Report an Issue (new ticket)" aria-label="Report an Issue" onClick={() => openReport()}>
                  +
                </Button>
                <Button variant="ghost" size="sm" title="Open my tickets" aria-label="My tickets" onClick={() => setMyTickets(true)}>
                  Tickets
                </Button>
              </span>
              <RowMenu label="Menu" trigger="Menu ▾" items={menu.filter((i) => i.label !== "Report an Issue" && i.label !== "My tickets")} />
            </>
          ) : (
            <>
              {/* TKT-0537: the same [ + | Tickets ] control for every role. + reports an issue; Tickets opens the ticket panel (everyone's own tickets for non-admins). */}
              <span className={styles.split} role="group" aria-label="Tickets">
                <Button variant="ghost" size="sm" data-tour="report" title="Report an Issue (new ticket)" aria-label="Report an Issue" onClick={() => openReport()}>
                  +
                </Button>
                <Button variant="ghost" size="sm" title={admin ? "Open the tickets panel" : "Open my tickets"} aria-label={admin ? "Tickets" : "My tickets"} onClick={() => (admin ? setTicketPanel(true) : setMyTickets(true))}>
                  Tickets
                </Button>
              </span>
              {install.available && (
                <Button variant="ghost" size="sm" onClick={() => void install.run()}>
                  Install app
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={signOut}>
                Sign out
              </Button>
            </>
          )}
        </div>
      </header>
      {tabs && (
        <nav ref={tabsRef} className={`${styles.tabs} u2-on-dark`} aria-label="Sections">
          {tabs.map((t) => {
            const current = pathname === t.href || pathname.startsWith(t.href + "/");
            return (
              <Link key={t.href} href={t.href} className={styles.tab} aria-current={current ? "page" : undefined}>
                {t.label}
              </Link>
            );
          })}
        </nav>
      )}
      <main id="u2-main" className={styles.main} style={{ ["--u2-sticky-top" as string]: tabs ? `calc(var(--u2-bar-height) + ${tabsHeight}px)` : "var(--u2-bar-height)" }}>
        {/* TKT-0462: a page opened from the dashboard (Syllabus Viewer, Question Solver, Recordings, a resource) gives a way back to it. */}
        {!tabs && SIDE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && (
          <p style={{ marginBottom: "var(--u2-space-3)" }}>
            <Link href={roleHomePath(user.UserType)} className="u2-pill">‹ Back to {admin ? "home" : "My Dashboard"}</Link>
          </p>
        )}
        {children}
      </main>
      <ReportIssueDialog key={reportKey} open={reporting} onOpenChange={setReporting} shot={reportShot} meta={reportMeta} />
      {admin && (
        <Sheet wide open={ticketPanel} onOpenChange={setTicketPanel} title="Tickets">
          {ticketPanel && <TicketsView />}
        </Sheet>
      )}
      {!admin && <MyTicketsSheet open={myTickets} onOpenChange={setMyTickets} />}
      <ScreenshotFab onCapture={(shot, meta) => openReport(shot, meta)} />
      {install.help}
    </>
  );
}
