# TKT-0440 proposal: a detailed, transparent invoice

Status: proposal only. Nothing is built. Written 3 Dec 2026. Owner instruction: build a proposal with a reference picture, nothing more.
Reference pictures (kept private, not in the repository, they show a real student's invoice): `data/ops-work/t440/current-1.png` (today's PDF) and `data/ops-work/t440/proposed.png` (the proposed layout, fake data).

## 1. The ask
Make the invoice more transparent and detailed (owner, 24 Nov 2026, after a parent could not tell why a month was charged as it was): the exact rate per class, the dates of every class charged, the number of classes, how the total is worked out, and any prorating or discount. Not urgent.

## 2. What the invoice shows today
The PDF (`app/api/invoices/pdf/route.js`) has one row per subject: item name, quantity 1, "Rate" and "Amount" (both equal to the amount charged), then Discount as a percentage and Total. It does not show hours, class dates, the monthly rate, proration or how a discount was taken. See `current-1.png`.
The data to explain a month already exists:
- `Invoice.LineItems[]` holds `ServiceID`, `BatchID`, `Amount`, `AttendedHours`, `ScheduledHours`, `HasAttendanceConflict`.
- The rate and its type come from the enrollment's batch rate (`Monthly`, `Hourly` or `OneOff`, `lib/billing.js`). Monthly: `rate / scheduledHours * attendedHours`. Hourly: `rate * attendedHours`.
- Class dates come from the schedule and attendance records of that service, student and month.
- Discounts come from `lib/invoiceDiscount.js` (`discountBreakdown`: percent, coupon, custom amount, in that order).

## 3. Proposed layout (see `proposed.png`)
Per subject, one row with: **Classes** (held of scheduled), **Dates of classes charged**, **Rate** (the monthly rate and the per-class figure it gives, or the hourly rate), **How worked out** (for example 312.50 × 6) and **Amount**. A line under the row lists classes not held and why (teacher absent, rescheduled). One-off charges (a book) show "one charge". Below the table, a step-by-step total: subtotal, each discount named with its amount, the total.
The same breakdown shows on screen in the student and parent portals and in the admin invoice sheet, from one shared function, so the PDF and the screen never disagree.

## 4. How the numbers are produced
1. A single function `invoiceBreakdown(invoice, db)` in `lib` returns, per line, `{ subject, billingType, monthlyRate, scheduledClasses, heldClasses, perClass, dates[], missed[{date, reason}], amount, workedOut }` and for the invoice `{ subtotal, discounts[], total }`.
2. It reads the invoice's own stored `LineItems` and `Amount` as the truth for money. It never recalculates what was charged; it only explains it. If the explanation does not reproduce the stored amount (for example the amount was edited by hand), the row shows the stored amount and the words "adjusted by Management" instead of a calculation that would disagree.
3. Class dates are those with attendance counted for that month, matching how `AttendedHours` was computed.
4. Currencies: lines show the invoice currency; the INR equivalent stays where it is today.

## 5. Edge cases the plan covers
Hourly rates; one-off items; carry-over lines; an enrollment that starts or ends mid-month (prorated by dates); a class held but marked absent (not charged, shown as not charged); classes with an attendance conflict (flagged, as today); invoices made before this change (no stored dates: the dates are rebuilt from the schedule, and if they cannot be, the row says "dates not recorded" and keeps the old layout); a discount larger than the subtotal (existing cap); several discounts at once (listed in order).

## 6. Phases (each ships alone)
1. `invoiceBreakdown` with tests that rebuild the stored amount for every live invoice (read only check against production data, report the count that match and each that does not).
2. The PDF layout.
3. The portal and admin screens.
Each phase: unit tests, the browser journey, a live check on three real invoices (monthly, hourly, one-off), and the changelog.

## 7. Risks
A calculation that disagrees with the stored amount would confuse parents more than today's plain page. That is why money is never recalculated and a mismatch falls back to the old layout. Long subjects (ten classes in a month) widen the table: the dates wrap in their cell, never the page.

## 8. Questions for the owner
1. Show the per-class figure for monthly rates (rate divided by scheduled classes)? Recommended: yes.
2. Show reasons for missed classes (teacher absent, rescheduled)? Recommended: yes, short words.
3. Is this for students and parents only, or for staff paychecks as well? Recommended: invoices first.
