import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/authz";
import { checkServices } from "@/lib/serviceStatus";

// On-demand version of app/api/cron/health-check/route.js's check, for a
// Management dashboard button. Deliberately does NOT touch getHealthState/
// setHealthState or send the alert email -- an admin's manual "check now"
// click must not corrupt the cron's own down->up transition tracking or
// double-send alerts; it only ever reports live status back to the caller.
export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;

  const results = await checkServices();

  return NextResponse.json({ results, checkedAt: new Date().toISOString() });
}
