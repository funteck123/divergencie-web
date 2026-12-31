import { NextResponse } from "next/server";
import { getHealthState, setHealthState } from "@/lib/mcqConfig";
import { sendEmail } from "@/lib/googleMail";
import { checkServices } from "@/lib/serviceStatus";

// Daily uptime check of what students use (lib/serviceStatus.js): the Question
// Solver's online copies and the Syllabus Viewer's tunnel. Vercel Cron on the
// Hobby plan only allows once-daily schedules, so an outage can run up to ~24h
// before this fires.
const ALERT_EMAIL = "divergenciecoaching@gmail.com";
export async function GET(req) {
  // Vercel sends `Authorization: Bearer $CRON_SECRET` on scheduled
  // invocations when CRON_SECRET is set -- rejects anyone else from
  // triggering this route (and the email it sends) on demand.
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const results = await checkServices();

  const priorState = (await getHealthState()) || {};
  const newState = {};
  const emails = [];

  for (const r of results) {
    const key = r.name;
    const wasUp = priorState[key] !== false; // treat unknown/first-run as "was up" -- only alert on an actual observed transition or a confirmed-down check, never on missing history
    newState[key] = r.up;

    if (!r.up) {
      // Down: alert every day this stays true (once-daily check means
      // this is at most one email/day per service, not spam).
      emails.push(`DOWN: ${r.name}\nReason: ${r.reason}`);
    } else if (r.up && wasUp === false) {
      // Recovered: was down on the last check, now up.
      emails.push(`RECOVERED: ${r.name} is back up.`);
    }
  }

  await setHealthState(newState);

  if (emails.length > 0) {
    const subject = results.some((r) => !r.up)
      ? `[DivergenCIE] Service down: ${results.filter((r) => !r.up).map((r) => r.name).join(", ")}`
      : `[DivergenCIE] Service recovered`;
    try {
      await sendEmail({ to: ALERT_EMAIL, subject, text: emails.join("\n\n") + `\n\nChecked at ${new Date().toISOString()}.` });
    } catch (e) {
      // Don't fail the whole cron run just because the email send failed
      // (e.g. the OAuth refresh token expiring again) -- the health state
      // above is still recorded either way, and this shows up in Vercel's
      // own runtime logs for manual follow-up.
      return NextResponse.json({ results, emailSent: false, emailError: e.message }, { status: 200 });
    }
  }

  return NextResponse.json({ results, emailSent: emails.length > 0 });
}
