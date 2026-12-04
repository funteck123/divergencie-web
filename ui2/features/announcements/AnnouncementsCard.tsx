"use client";

import { Badge } from "@/ui2/components/Badge";
import { Button } from "@/ui2/components/Button";
import { Card } from "@/ui2/features/portal/Cards";
import { useAnnouncements, useMarkAnnouncementsRead } from "@/ui2/queries/announcements";
import "./announcements.css";

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };

/** TKT-0439: what DivergenCIE has announced to this person, newest first, unread marked. Shows nothing until there is something to read. */
export function AnnouncementsCard() {
  const q = useAnnouncements();
  const mark = useMarkAnnouncementsRead();
  if (q.error) return null; // an announcement fault must never break the dashboard
  if (!q.data) return null; // owner, 4 Dec 2026 ("why this extra space"): a grey box held the place while loading and left a gap whenever there was nothing to show
  if (q.data.length === 0) return null;
  const unread = q.data.filter((a) => a.unread);
  return (
    <div data-tour="notifications">
      <Card title="Notifications" actions={unread.length > 0 ? <Button size="sm" variant="ghost" loading={mark.isPending} onClick={() => mark.mutate("all")}>Mark all read</Button> : undefined}>
        <div className="u2-ann">
          {q.data.map((a) => (
            <article key={a.AnnouncementID} className="u2-ann__item" aria-label={a.Title}>
              <header className="u2-ann__head">
                <h3>{a.Title}</h3>
                {a.unread && <Badge kind="info">New</Badge>}
                <time className="u2-muted" dateTime={a.CreatedAt}>{when(a.CreatedAt)}</time>
              </header>
              <p className="u2-ann__body">{a.Body}</p>
              {a.unread && <Button size="sm" variant="ghost" onClick={() => mark.mutate([a.AnnouncementID])}>Mark read</Button>}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
