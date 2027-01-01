"use client";

import { useMemo } from "react";
import { AppShell } from "@/ui2/components/AppShell";
import type { SessionUser } from "@/ui2/components/RequireUser";
import { Skeleton } from "@/ui2/components/Skeleton";
import { AnnouncementsCard } from "@/ui2/features/announcements/AnnouncementsCard";
import { EnrollmentsCard, GuidesCard, ResourcesCard } from "@/ui2/features/portal/Cards";
import { ClassroomButton } from "@/ui2/features/portal/ClassroomButton";
import { ScheduleCard } from "@/ui2/features/portal/ScheduleCard";
import { StudentGuide } from "@/ui2/features/portal/StudentGuide";
import { enrolledServices } from "@/ui2/features/portal/portalLogic";
import { useBillActions } from "@/ui2/queries/portalActions";
import { useMe, useReloadMe } from "@/ui2/queries/me";
import { InfoSection } from "./InfoSection";
import { InvoicesSection } from "./InvoicesSection";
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
      <div className="u2-accounts v3">
      {me.error ? (
        <p role="alert" className="u2-errorbox">Could not load your dashboard: {me.error.message}</p>
      ) : !data ? (
        <Skeleton height={240} />
      ) : (
        <>
          <StudentGuide userId={user.UserID} portalLine action={<ClassroomButton inBar />} />
          <AnnouncementsCard />
          <InfoSection user={data.user} />
          {/* TKT-0631: enrollments, resources, guides and the schedule are the current page's own cards */}
          <EnrollmentsCard services={services} labels={data.facilitatorLabels} />
          <ResourcesCard services={services} user={data.user} showExternalTools />
          <GuidesCard guides={data.guides} />
          <ScheduleCard viewMenu listRows={4.5} user={{ UserID: user.UserID, Name: user.Name, UserType: "Student", Timezone: data.user.Timezone }} services={services} scheduleItems={data.scheduleItems ?? []} attendance={data.attendanceItems ?? []} rescheduleRequests={data.rescheduleRequests ?? []} showDay fixedList onChanged={() => void reload()} />
          <InvoicesSection bills={data.invoices} services={data.services ?? []} currency={data.user.Currency || "INR"} email={data.user.Email} studentName={data.user.Name} onMarkUnpaid={actions.markUnpaid} onConfirmPaid={actions.confirmPaid} />
        </>
      )}
      </div>
    </AppShell>
  );
}
