"use client";

import { useMemo } from "react";
import { AppShell } from "@/ui2/components/AppShell";
import type { SessionUser } from "@/ui2/components/RequireUser";
import { Skeleton } from "@/ui2/components/Skeleton";
import { AnnouncementsCard } from "@/ui2/features/announcements/AnnouncementsCard";
import { ClassroomButton } from "@/ui2/features/portal/ClassroomButton";
import { enrolledServices } from "@/ui2/features/portal/portalLogic";
import { useBillActions } from "@/ui2/queries/portalActions";
import { useMe, useReloadMe } from "@/ui2/queries/me";
import { CoursesSection } from "./CoursesSection";
import { InfoSection } from "./InfoSection";
import { InvoicesSection } from "./InvoicesSection";
import { ResourcesSection } from "./ResourcesSection";
import { ScheduleSection } from "./ScheduleSection";
import "./v3.css";

/** TKT-0630: the trial student page. Same data and actions as the current one, drawn compactly. */
export function StudentDashboard({ user }: { user: SessionUser }) {
  const me = useMe(user.UserID);
  const data = me.data;
  const reload = useReloadMe(user.UserID);
  const actions = useBillActions(user.UserID);
  const services = useMemo(() => enrolledServices(data?.enrollments, data?.services), [data]);
  // the same top bar as the current page (owner, 1 Jan 2027)
  return (
    <AppShell user={user}>
      <div className="v3">
      {me.error ? (
        <p role="alert" className="u2-errorbox">Could not load your dashboard: {me.error.message}</p>
      ) : !data ? (
        <Skeleton height={240} />
      ) : (
        <>
          <div className="v3-title">
            <div><h1>My Dashboard</h1><span className="u2-muted">Student Portal</span></div>
            <ClassroomButton inBar />
          </div>
          <AnnouncementsCard />
          <InfoSection user={data.user} />
          <CoursesSection services={services} labels={data.facilitatorLabels} />
          <ResourcesSection services={services} user={data.user} guides={data.guides} />
          <ScheduleSection user={{ UserID: user.UserID, Name: user.Name, Timezone: data.user.Timezone }} services={services} scheduleItems={data.scheduleItems ?? []} attendance={data.attendanceItems ?? []} requests={data.rescheduleRequests ?? []} onChanged={() => void reload()} />
          <InvoicesSection bills={data.invoices} services={data.services ?? []} currency={data.user.Currency || "INR"} email={data.user.Email} studentName={data.user.Name} onMarkUnpaid={actions.markUnpaid} onConfirmPaid={actions.confirmPaid} />
        </>
      )}
      </div>
    </AppShell>
  );
}
