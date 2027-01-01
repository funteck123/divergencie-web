"use client";

import { useState } from "react";
import { formatInternationalNumber } from "@/lib/countryCodes";
import { timezoneLabel } from "@/lib/timezones";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import type { UserRecord } from "@/ui2/queries/types";

/** "My Info" condensed: the two links and the status on the title row, who, study facts in one row, then timezone and currency. The rest is one tap away. */
export function InfoSection({ user }: { user: UserRecord }) {
  const [more, setMore] = useState(false);
  const facts: [string, string][] = [["Course", user.Course || "—"], ["Batch", user.Batch || "—"], ["School", user.School || "—"], ["Email", user.Email || "—"]];
  const rest: [string, string][] = [
    ["Location", user.Location || "—"],
    ["WhatsApp Number", formatInternationalNumber(user.WhatsAppNumber) || "—"],
    ["Parent WhatsApp Number", formatInternationalNumber(user.ParentWhatsAppNumber) || "—"],
  ];
  const links = [["Timesheet", user.TimesheetURL], ["Progress Tracker", user.ProgressTrackerURL]].filter((l): l is [string, string] => !!l[1]);
  return (
    <section className="v3-card" data-tour="info" aria-label="My Info">
      <div className="v3-infohead">
        <h2>My Info</h2>
        {links.map(([label, url]) => <a key={label} className="u2-pill" href={url} target="_blank" rel="noreferrer">{label}</a>)}
        {user.Status && <Badge kind={user.Status === "Active" || user.Status === "Converted" ? "success" : "neutral"}>{user.Status === "Converted" ? "Active" : user.Status}</Badge>}
      </div>
      <div className="v3-line"><strong>{user.Name}</strong><span className="u2-muted">{user.UserID} · {user.UserType}</span></div>
      <dl className="v3-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd title={v}>{v}</dd></div>)}
      </dl>
      {/* closed: the button ends the timezone row. Open: it wraps below what it opened, so it is always at the card's bottom right */}
      <div className="v3-foot">
        <dl className="v3-region">
          <div><dt>Timezone</dt><dd>{String(timezoneLabel(user.Timezone))}</dd></div>
          <div><dt>Currency</dt><dd>{user.Currency || "INR"}</dd></div>
        </dl>
        {more && (
          <dl className="v3-more">
            {rest.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        )}
        <Button size="sm" variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less details" : "More details"}</Button>
      </div>
    </section>
  );
}
