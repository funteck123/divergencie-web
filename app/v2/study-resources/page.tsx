"use client";

import { AppShell } from "@/ui2/components/AppShell";
import { RequireUser } from "@/ui2/components/RequireUser";
import { PortalChrome } from "@/ui2/features/portal/PortalChrome";
import { StudyResourcesView } from "@/ui2/features/studyresources/StudyResourcesView";

// TKT-0509: DC Study Resources, next to the Question Solver and the Syllabus Viewer.
export default function StudyResourcesPage() {
  return (
    <RequireUser allow={["Student", "Teacher", "Staff", "Ambassador", "Management"]}>
      {(user) => (
        <PortalChrome>
          <AppShell user={user}>
            <div className="u2-accounts">
              <h1>DC Study Resources</h1>
              <StudyResourcesView />
            </div>
          </AppShell>
        </PortalChrome>
      )}
    </RequireUser>
  );
}
