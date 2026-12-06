import type { ShellTab } from "@/ui2/components/AppShell";

/** The Management sections, in the classic order. `built` flips as each phase ships. */
export const MANAGEMENT_SECTIONS = [
  { slug: "applications", label: "Applications", built: true },
  { slug: "pipeline", label: "Pipeline", built: true },
  { slug: "accounts", label: "Accounts", built: true },
  { slug: "services", label: "Services", built: true },
  { slug: "schedule", label: "Schedule", built: true },
  { slug: "enrollments", label: "Enrollments", built: true },
  { slug: "billing", label: "Billing", built: true },
  { slug: "recordings", label: "Recordings", built: true },
  { slug: "lecture-notes", label: "Lecture notes", built: true },
  { slug: "guides", label: "Guides", built: true },
  { slug: "templates", label: "Templates", built: true },
  { slug: "tickets", label: "Tickets", built: true },
  { slug: "notifications", label: "Notifications", built: true },
  { slug: "audit-log", label: "Audit Log", built: true },
] as const;

/** TKT-0520: Tickets is not a tab: it opens from the "+ | Tickets" control in the top bar. The /v2/management/tickets page still works as a direct link. */
export const MANAGEMENT_TABS: readonly ShellTab[] = MANAGEMENT_SECTIONS.filter((s) => s.slug !== "tickets").map((s) => ({ href: `/v2/management/${s.slug}`, label: s.label }));
