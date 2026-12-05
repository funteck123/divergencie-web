"use client";

import { AppShell } from "@/ui2/components/AppShell";
import { RequireUser } from "@/ui2/components/RequireUser";
import { PortalChrome } from "@/ui2/features/portal/PortalChrome";
import { DocumentationView } from "@/ui2/features/documentation/DocumentationView";

// Owner request 5 Dec 2026: documentation. Management only for now; later each role opens it and sees its own section (docsFor in docs.ts).
export default function DocumentationPage() {
  return (
    <RequireUser allow={["Management"]}>
      {(user) => (
        <PortalChrome>
          <AppShell user={user}>
            <div className="u2-accounts">
              <h1>Documentation</h1>
              <DocumentationView role={user.UserType} />
            </div>
          </AppShell>
        </PortalChrome>
      )}
    </RequireUser>
  );
}
