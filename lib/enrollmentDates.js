// Is an enrollment live in the week that starts on `today`? A weekly schedule picture shows the recurring pattern for the next
// seven days, so an enrollment counts when it has started by the last of those days and has not ended before today.
// Dates are "YYYY-MM-DD" strings (or empty for "no limit"), so plain string comparison is a correct date comparison.
export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// TKT-0515/0517: a paused enrollment keeps its record and its dates but is hidden from the person's schedule. PausedAt is the date it was paused ("" = not paused).
export function isPaused(enrollment, today) {
  return !!enrollment.PausedAt && enrollment.PausedAt <= today && !(enrollment.EndDate && enrollment.EndDate < today);
}

/** One word for the row indicator: "ended", "paused" or "active". */
export function enrollmentState(enrollment, today) {
  if (enrollment.EndDate && enrollment.EndDate <= today) return "ended"; // display only: End on a row reads as ended at once; the schedule still shows today's classes
  if (isPaused(enrollment, today)) return "paused";
  return "active";
}

export function isEnrollmentLiveThisWeek(enrollment, today) {
  if (isPaused(enrollment, today)) return false;
  const lastDay = addDays(today, 6);
  if (enrollment.StartDate && enrollment.StartDate > lastDay) return false;
  if (enrollment.EndDate && enrollment.EndDate < today) return false;
  return true;
}

export function todayString(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
