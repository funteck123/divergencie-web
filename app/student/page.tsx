"use client";

import { RequireUser } from "@/ui2/components/RequireUser";
import { PortalChrome } from "@/ui2/features/portal/PortalChrome";
import { StudentDashboard } from "@/ui2/features/student/StudentDashboard";

export default function StudentPage() {
  return (
    <RequireUser allow={["Student"]}>
      {(user) => (
        <PortalChrome>
          <StudentDashboard user={user} />
        </PortalChrome>
      )}
    </RequireUser>
  );
}
