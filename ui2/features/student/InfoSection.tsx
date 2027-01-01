"use client";

import { useState } from "react";
import { formatInternationalNumber } from "@/lib/countryCodes";
import { timezoneLabel } from "@/lib/timezones";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { DataTable, type Column } from "@/ui2/components/DataTable";
import { useMediaQuery } from "@/ui2/lib/useMediaQuery";
import type { UserRecord } from "@/ui2/queries/types";

/** "My Info", built like "My Enrollments" under it: the same box and the same list (label and value rows on a phone, a table on wide screens). */
export function InfoSection({ user }: { user: UserRecord }) {
  const [more, setMore] = useState(false);
  const narrow = useMediaQuery("(max-width: 767px)");
  const text = (id: string, header: string, width: number, value: string): Column<UserRecord> => ({ id, header, width, tip: () => value, cell: () => value || "—" });
  const cols: Column<UserRecord>[] = [
    { id: "name", header: "Name", width: 260, cell: () => <>{user.Name} <span className="u2-muted stu-id">{user.UserID} · {user.UserType}</span></> },
    text("course", "Course", 80, user.Course || ""),
    text("batch", "Batch", 52, user.Batch || ""),
    text("school", "School", 90, user.School || ""),
    text("email", "Email", 230, user.Email || ""),
    text("tz", "Timezone", 90, String(timezoneLabel(user.Timezone))),
    text("currency", "Currency", 80, user.Currency || "INR"),
    ...(more
      ? [
          text("location", "Location", 90, user.Location || ""),
          text("wa", "WhatsApp Number", 140, formatInternationalNumber(user.WhatsAppNumber) || ""),
          text("parent", "Parent WhatsApp Number", 180, formatInternationalNumber(user.ParentWhatsAppNumber) || ""),
        ]
      : []),
    // takes the room left over, as in My Enrollments (a table only: cards have no columns)
    ...(narrow ? [] : [{ id: "rest", header: "", cell: () => null }]),
  ];
  const links = [["Timesheet", user.TimesheetURL], ["Progress Tracker", user.ProgressTrackerURL]].filter((l): l is [string, string] => !!l[1]);
  return (
    <section className="u2-box" data-tour="info" aria-label="My Info">
      <div className="stu-infohead">
        <h2>My Info</h2>
        {links.map(([label, url]) => <a key={label} className="u2-pill" href={url} target="_blank" rel="noreferrer">{label}</a>)}
        {user.Status && <Badge kind={user.Status === "Active" || user.Status === "Converted" ? "success" : "neutral"}>{user.Status === "Converted" ? "Active" : user.Status}</Badge>}
      </div>
      <DataTable toolsInto={null} caption="My info" rows={[user]} columns={cols} rowKey={(u) => u.UserID} />
      <div className="stu-infofoot">
        <Button size="sm" variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less details" : "More details"}</Button>
      </div>
    </section>
  );
}
