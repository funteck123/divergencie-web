"use client";

import type { SessionUser } from "@/ui2/components/RequireUser";
import "./v3.css";

/** Phase 1, the global sketch: what goes where, top to bottom. */
export function StudentDashboard({ user }: { user: SessionUser }) {
  return (
    <div className="v3">
      <main className="v3-main">
        {["Top bar", "Viewing-as banner", "My Dashboard + DC Classroom", "My Info", "My Enrollments", "Resources & Guides", "My Schedule", "My Invoices"].map((b) => (
          <div key={b} className="v3-block">{b}{b === "My Info" ? `: ${user.Name}` : ""}</div>
        ))}
      </main>
    </div>
  );
}
