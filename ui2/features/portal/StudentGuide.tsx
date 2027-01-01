"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/ui2/components/Button";
import { GuideTour, type TourStep } from "@/ui2/components/GuideTour";
import "@/ui2/components/GuideTour.css";

/** The student's page, part by part. A part that is not on the screen (a menu on a phone, for example) is skipped. */
export const STUDENT_STEPS: TourStep[] = [
  { target: '[data-tour="classroom"]', title: "DC Classroom", text: "Join your classes here. The same room is used for every class." },
  { target: '[data-tour="info"]', title: "My Info", text: "Your account details. Check your course and batch. If something is wrong, tell us with Report an Issue." },
  { target: '[data-tour="enrollments"]', title: "My Enrollments", text: "The courses you are enrolled in, with the days and times of each class." },
  { target: '[data-tour="resources"]', title: "Resources", text: "Open your recordings, practise past papers in the Question Solver, draw on the Whiteboard and read the syllabus." },
  { target: '[data-tour="guides"]', title: "Guides", text: "Help documents and useful links from DivergenCIE." },
  { target: '[data-tour="schedule"]', title: "My Schedule", text: "Your classes. Switch between Weekly, Calendar and List, or get your schedule as a picture." },
  { target: '[data-tour="invoices"]', title: "My Invoices", text: "See what is due. Use Pay online where it shows, then press Mark as paid." },
  { target: '[data-tour="report"]', title: "Something wrong?", text: "Report it from here. You can add a screenshot and draw on it. Our replies are under My tickets." },
];

/** TKT-0553: the owner asked to hide the "How to use" button and the tour invitation on the student dashboard for now. Set this to true to bring both back. */
export const SHOW_HOW_TO = false;

const key = (userId: string) => `u2.tour.seen:${userId}`;

/**
 * The "How to use" button, and a one-time invitation for a person who has not seen the guide on this device. The guide never starts by itself:
 * studies of forced walkthroughs found they do not help people finish tasks, so the person chooses, and can open it again at any time.
 */
export function StudentGuide({ userId, action, portalLine = false }: { userId: string; action?: ReactNode; /** "Student Portal" under a smaller title (the trial page). */ portalLine?: boolean }) {
  const [open, setOpen] = useState(false);
  // This is drawn in the browser only (after the dashboard has loaded), so the device's memory can be read straight away.
  const [invite, setInvite] = useState(() => {
    try { return window.localStorage.getItem(key(userId)) !== "1"; } catch { return false; }
  });
  const remember = () => {
    setInvite(false);
    try { window.localStorage.setItem(key(userId), "1"); } catch { /* private mode: the invitation shows again next time */ }
  };
  const start = () => { remember(); setOpen(true); };
  // A keyboard user ends where they started, also when the tour was opened from the invitation that is now gone.
  const close = () => { setOpen(false); window.setTimeout(() => document.querySelector<HTMLElement>("[data-guide-open]")?.focus(), 0); };
  return (
    <>
      <div className="u2-toolbar">
        {portalLine ? (
          // both lines together are no taller than the buttons beside them, which stretch to the row's height
          <div className="u2-pagetitle">
            <h1>My Dashboard</h1>
            <span className="u2-muted">Student Portal</span>
          </div>
        ) : (
          <h1>My Dashboard</h1>
        )}
        <span className="u2-toolbar__new u2-titlebar-actions">
          {action}
          {SHOW_HOW_TO && <Button size="sm" variant="secondary" data-guide-open onClick={start}>How to use</Button>}
        </span>
      </div>
      {SHOW_HOW_TO && invite && (
        <section className="u2-box u2-tour__invite" aria-label="New here">
          <p><strong className="u2-strong">New here?</strong> Take a one minute tour of your page.</p>
          <Button size="sm" variant="primary" onClick={start}>Start tour</Button>
          <Button size="sm" variant="ghost" onClick={remember}>Not now</Button>
        </section>
      )}
      {open && <GuideTour steps={STUDENT_STEPS} onClose={close} />}
    </>
  );
}
