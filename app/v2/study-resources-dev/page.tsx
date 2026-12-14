"use client";

import { useState } from "react";
import { AppShell } from "@/ui2/components/AppShell";
import { RequireUser } from "@/ui2/components/RequireUser";
import { PortalChrome } from "@/ui2/features/portal/PortalChrome";
import { StudyResourcesDev } from "@/ui2/features/studyresources/StudyResourcesDev";
import { designFrom, type Design } from "@/ui2/features/studyresources/studyDevLogic";

// The rebuilt DC Study Resources, on trial for teachers and Management (owner, 14 Dec 2026). The current page stays at /v2/study-resources.
export default function StudyResourcesDevPage() {
  const [design, setDesign] = useState<Design>(() => designFrom(typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("design")));
  const choose = (d: Design) => { setDesign(d); window.history.replaceState(null, "", `?design=${d}`); };
  return (
    <RequireUser allow={["Teacher", "Management"]}>
      {(user) => (
        <PortalChrome>
          <AppShell user={user}>
            <div className="u2-accounts">
              <h1>DC Study Resources (dev)</h1>
              <StudyResourcesDev design={design} onDesign={choose} userId={user.UserID} />
            </div>
          </AppShell>
        </PortalChrome>
      )}
    </RequireUser>
  );
}
