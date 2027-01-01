"use client";

import { useState } from "react";
import { formatInternationalNumber } from "@/lib/countryCodes";
import { timezoneLabel } from "@/lib/timezones";
import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import type { UserRecord } from "@/ui2/queries/types";

/** "My Info" condensed: the two links and the status on the title row, who, then the facts in a grid. A few are one tap away. */
export function InfoSection({ user }: { user: UserRecord }) {
  const [more, setMore] = useState(false);
  // [place in the grid (v3.css), label, value]; the ones marked `more` show once the card is opened
  const facts: [string, string, string, boolean?][] = [
    ["course", "Course", user.Course || "—"],
    ["batch", "Batch", user.Batch || "—"],
    ["school", "School", user.School || "—"],
    ["email", "Email", user.Email || "—"],
    ["tz", "Timezone", String(timezoneLabel(user.Timezone))],
    ["currency", "Currency", user.Currency || "INR"],
    ["location", "Location", user.Location || "—", true],
    ["wa", "WhatsApp Number", formatInternationalNumber(user.WhatsAppNumber) || "—", true],
    ["parent", "Parent WhatsApp Number", formatInternationalNumber(user.ParentWhatsAppNumber) || "—", true],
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
      {/* closed: the button ends the timezone row. Open: it is the card's last row, so always at the bottom right */}
      <div className={more ? "v3-sheet v3-sheet--open" : "v3-sheet"}>
        <dl className="v3-sheet__list">
          {facts.filter(([, , , extra]) => more || !extra).map(([id, k, v]) => <div key={id} className={`v3-f v3-f--${id}`}><dt>{k}</dt><dd title={v}>{v}</dd></div>)}
        </dl>
        <Button size="sm" variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less details" : "More details"}</Button>
      </div>
    </section>
  );
}
