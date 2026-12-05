# TKT-0513 plan: ending enrollments when accounts go inactive

Status: plan only, nothing built. Written 5 Dec 2026, for the owner to approve or change.

## What the owner asked (5 Dec 2026, dictated)
1. Look at the data logs for when this started and use that as the start date. Then discuss how to pause the enrollments of people whose accounts are now inactive.
2. Many enrollments are still open although the student or teacher is gone, so the schedule keeps running and no longer matches reality.
3. Not every batch ends. The chain is: students leave, then the teacher's enrollment ends, then the service goes dormant. When students enroll again, then a teacher, the service restarts.
4. Every end needs a confirmation. People sometimes deactivate an account meaning to bring it back soon.
5. Deactivating an account offers "end all this account's enrollments?". If a service is left with no students, offer to end the teachers' enrollments. If it is left with no students and no teachers, offer to end (pause) the service.
6. On reactivation the old records stay. A new enrollment is made for the same service with a new start date.

## What the data says today (read-only check, 5 Dec 2026, all 57 accounts, all enrollments)
- 57 accounts: 29 Active, 14 Inactive, 14 Converted (trial and interview accounts that became real accounts).
- Open enrollments (no end date) held by non-Active accounts: 14. All 14 belong to students, 5 different Inactive students. No Inactive teacher has an open enrollment.
- 3 enrollments of non-Active accounts already have an end date (1 Sep to 3 Oct 2026).
- No field or log records when an account became inactive. Accounts have no "inactive since" date, and enrollments and services hold only StartDate and EndDate. So "when this started" cannot be read from the data. Proposal: use the end date the owner names, or the date the owner approves this plan, as the end date for the 14.
- 37 services have no open enrollment at all. Services with open teacher-only enrollments: 0.

## Proposal
1. **Backfill (one time, needs owner approval of the list).** Show the 14 open enrollments with student, service, batch and start date. After approval, set an EndDate on each (date chosen by the owner). Back up first. Write through the existing enrollments route, one record at a time, never a bulk loop over all records.
2. **Deactivate flow.** When Management sets an account to Inactive, ask: "End all of this account's enrollments?" with the list. Choices: End them (EndDate = today or a date picked), or Keep them (for a short break). Nothing ends without the person pressing a button.
3. **Chain prompts.** After enrollments end, if a service is left with no open student enrollment, ask whether to end the teachers' enrollments in it. If it is then left with no open student and no open teacher enrollment, ask whether to pause the service (hidden from new bookings and the schedule generator, record kept).
4. **Reactivation.** Setting an account back to Active shows its ended enrollments and offers "Enroll again" with a new start date. Old records stay as history. A paused service restarts when a student and then a teacher enroll again.
5. **Schedule.** The schedule generator skips a paused service and a service with no open student enrollment, so the schedule stops showing classes nobody attends.

## Not decided (owner to say)
- What end date the backfill uses.
- Whether Converted (trial and interview) accounts follow the same rule. They hold no open enrollments today.
- Whether "pause the service" is a new status on the service or reuses an end date on the service.

## Proof before it counts as done
Unit tests for the chain rules, a browser journey on fake data for each prompt, a before and after count of open enrollments of non-Active accounts on the live site, and the schedule checked for the paused services.

## Owner answers, 5 Dec 2026 (21:48)
- End date for the 14: from last activity, always the 1st of a month. Proposed (not applied): the 1st of the month after the last Present attendance in that service. Manya (2 services): 01/11/2026. Amakie: Physics, Maths, Biology, English 01/10/2026; Chemistry 01/11/2026. Riddhi (5 services): 01/11/2026. Two enrollments (a student with no start date and no attendance, and another the same) have no activity to go by: owner to say.
- Trial and interview accounts: the owner asked what the question meant. They hold no enrollments, so the rule changes nothing for them; recommended: leave them out.
- Pausing a service: a new status on the service, not an end date.
