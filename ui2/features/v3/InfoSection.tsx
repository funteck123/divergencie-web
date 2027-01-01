"use client";

import { useState } from "react";
import { formatInternationalNumber } from "@/lib/countryCodes";
import { timezoneLabel } from "@/lib/timezones";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import type { UserRecord } from "@/ui2/queries/types";

/** "My Info" condensed: who, then study facts in one row. Everything else the current page shows is one tap away. */
export function InfoSection({ user }: { user: UserRecord }) {
  const [more, setMore] = useState(false);
  const facts: [string, string][] = [["Course", user.Course || "—"], ["Batch", user.Batch || "—"], ["School", user.School || "—"], ["Email", user.Email || "—"]];
  const rest: [string, string][] = [
    ["Timezone", String(timezoneLabel(user.Timezone))],
    ["WhatsApp Number", formatInternationalNumber(user.WhatsAppNumber) || "—"],
    ["Parent WhatsApp Number", formatInternationalNumber(user.ParentWhatsAppNumber) || "—"],
  ];
  const links = [["Timesheet", user.TimesheetURL], ["Progress Tracker", user.ProgressTrackerURL]].filter((l): l is [string, string] => !!l[1]);
  return (
    <section className="v3-card" data-tour="info" aria-label="My Info">
      <div className="v3-head">
        <h2>My Info</h2>
        {user.Status && <Badge kind={user.Status === "Active" || user.Status === "Converted" ? "success" : "neutral"}>{user.Status === "Converted" ? "Active" : user.Status}</Badge>}
      </div>
      <div className="v3-line"><strong>{user.Name}</strong><span className="u2-muted">{user.UserID} · {user.UserType}</span></div>
      <dl className="v3-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd title={v}>{v}</dd></div>)}
      </dl>
      <div className="v3-head">
        <span className="u2-muted">{[user.Location, user.Currency || "INR"].filter(Boolean).join(" · ")}</span>
        <Button size="sm" variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less" : "More details"}</Button>
      </div>
      {more && (
        <>
          <dl className="v3-more">
            {rest.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {links.length > 0 && <div className="v3-pills">{links.map(([label, url]) => <a key={label} className="u2-pill" href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>}
        </>
      )}
    </section>
  );
}
