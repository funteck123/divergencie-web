import { NextResponse } from "next/server";
import { readDB, readCollections, writeDB, nextId, deleteRecords, getUserAndCredentials, usernameTaken, saveUserAndCredentials } from "@/lib/db";
import { isValidTimezone, normalizeTimezone } from "@/lib/timezones";
import { requireManagement } from "@/lib/authz";
import { logAudit } from "@/lib/logging";
import { DEPARTMENTS, ROLE_ELIGIBLE, FIXED_DEPARTMENT, CURRENCIES } from "@/lib/accountTypes";
import { generatePassword, hashPassword } from "@/lib/passwords";
import { createTimesheet } from "@/lib/timesheetAutomator";
import { createProgressTracker } from "@/lib/progressTrackerAutomator";
import { gatherAccountRelatedRecords, deleteGatheredRecords, writeDeletionBackup } from "@/lib/accountDeletion";
import { formatInternationalNumber } from "@/lib/countryCodes";

// Re-exported for existing importers (e.g. api/paychecks/pdf/route.js),
// lib/accountTypes.js is the single source of truth now, shared with the
// client-side dashboard, but this route re-exports so nothing else has to
// change its import path.
export { DEPARTMENTS, ROLE_ELIGIBLE, FIXED_DEPARTMENT };

export async function GET(req) {
  const { error } = requireManagement(req);
  if (error) return error;

  const db = await readCollections(["users", "credentials"]); // TKT-0479: the account list needs two tables, not the whole database
  // SECURITY: this used to also join+return cred.Password (plaintext) --
  // confirmed live-exploitable (red-team pass, 2026-08-24): any Management
  // caller got every real account's actual login password back in this
  // response. Passwords are hashed now and can't be read back at all, only
  // regenerated; Username is still safe/useful to show here.
  const users = db.users.map((u) => {
    const cred = db.credentials.find((c) => c.UserID === u.UserID);
    return cred ? { ...u, Username: cred.Username } : { ...u };
  });
  return NextResponse.json({ users });
}

function makeUsername(name, db) {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  let candidate = base;
  let n = 1;
  while (db.credentials.some((c) => c.Username === candidate)) {
    n += 1;
    candidate = `${base}${n}`;
  }
  return candidate;
}
const ID_PREFIX = {
  Management: "MGT",
  Teacher: "TCH",
  Staff: "STF",
  Student: "STU",
  Parent: "PAR",
  TrialAcc: "TRL",
  TeacherInterviewAcc: "TIN",
  StaffInterviewAcc: "SIN",
  AmbassadorInterviewAcc: "AIN",
  Ambassador: "AMB",
};

// Batch is the cohort attribute for Student and Teacher accounts (which
// cohort/intake they belong to), independent of Department now that
// Teacher/Ambassador also carry a Department value.
function applyBatch(user, userType, batch) {
  if (userType === "Student" || userType === "Teacher") {
    user.Batch = batch || "";
  } else {
    delete user.Batch;
  }
}

function applyDepartment(user, userType, department) {
  if (FIXED_DEPARTMENT[userType]) {
    user.Department = FIXED_DEPARTMENT[userType];
  } else if (userType === "Staff") {
    user.Department = department || "";
  } else {
    delete user.Department;
  }
}

function applyRole(user, userType, role) {
  if (ROLE_ELIGIBLE.includes(userType)) {
    user.Role = role || "";
  } else {
    delete user.Role;
  }
}

// Passport/IC number, shown on the Teacher/Staff/Ambassador payslip PDF,
// same eligibility as Role.
// TKT-0500: how students see a teacher or staff member ("Mr", "Ms", "Mrs", "Dr"); empty means no title is shown. Same eligibility as Role.
const TITLES = ["", "Mr", "Ms", "Mrs", "Dr"];
function applyTitle(user, userType, title) {
  if (ROLE_ELIGIBLE.includes(userType) && TITLES.includes(title || "")) {
    if (title) user.Title = title;
    else delete user.Title;
  }
}

function applyPassportNumber(user, userType, passportNumber) {
  if (ROLE_ELIGIBLE.includes(userType)) {
    user.PassportNumber = passportNumber || "";
  } else {
    delete user.PassportNumber;
  }
}

// Teacher/Staff/Ambassador's own WhatsApp contact number, same
// ROLE_ELIGIBLE eligibility as Role/PassportNumber, reusing the same
// WhatsAppNumber field Student already has (applyStudentExtras below) since
// the two UserType buckets never overlap, keeps display code (e.g. MyInfo)
// simple. Student is explicitly left untouched here: applyStudentExtras is
// the sole owner of Student's own WhatsAppNumber, called separately.
function applyWhatsAppNumber(user, userType, whatsappNumber) {
  if (ROLE_ELIGIBLE.includes(userType)) {
    user.WhatsAppNumber = formatInternationalNumber(whatsappNumber) || "";
  } else if (userType !== "Student") {
    delete user.WhatsAppNumber;
  }
}

// Teacher/Staff/Ambassador's own contact email, same pattern as
// applyWhatsAppNumber above (ROLE_ELIGIBLE eligibility, reuses Student's
// Email field name since the two buckets never overlap, Student left
// untouched here since applyStudentExtras owns that case).
function applyEmail(user, userType, email) {
  if (ROLE_ELIGIBLE.includes(userType)) {
    user.Email = email || "";
  } else if (userType !== "Student") {
    delete user.Email;
  }
}

// Every account type carries a Currency, Services have their own Currency
// too (the rate's denomination), but the invoice/paycheck's final total is
// always shown in the billed user's Currency, not the Service's.
function applyCurrency(user, currency) {
  user.Currency = currency || "INR";
}

// Staff's own Work Folder (Google Drive) and Timesheet links, properties of
// the Staff account itself, not tied to any Service/enrollment, which is why
// they're set here instead of through the per-Service Resources section.
// TimesheetURL is the same field name Student uses for its own Timesheet
// (applyStudentExtras owns that case) since the two UserType buckets never
// overlap.
// TKT-0208: Teacher gets the same Work Folder/Timesheet fields Staff
// already had -- these were previously Staff-only, silently dropped for
// every other UserType including Teacher.
function applyStaffExtras(user, userType, { workFolderUrl, timesheetUrl } = {}) {
  if (["Staff", "Teacher"].includes(userType)) {
    if (workFolderUrl !== undefined) user.WorkFolderURL = workFolderUrl || "";
    if (timesheetUrl !== undefined) user.TimesheetURL = timesheetUrl || "";
  } else {
    delete user.WorkFolderURL;
    if (userType !== "Student") delete user.TimesheetURL;
  }
}

// Student-only contact/admin fields. ProgressTrackerURL is a link
// Management sets manually per student (no generation logic here, just a
// stored string). GroupSent/GCRSent/ScheduleSent are a private onboarding
// checklist for Management (has the student's Group/Google Classroom Room/
// Schedule actually been communicated to them yet), not derived from
// anything, just flags Management toggles by hand. TimesheetURL is NOT
// deleted here for non-Student, applyStaffExtras above owns that field's
// deletion for every UserType except Student/Staff.
function applyStudentExtras(user, userType, fields) {
  if (userType !== "Student") {
    for (const key of ["ParentWhatsAppNumber", "ParentEmail", "School", "Location", "Notes", "Gender", "Subjects", "HelpWanted", "ReferrerName", "ReferrerUserID", "HeardAbout", "ScoreAStar", "ProgressTrackerURL", "GroupSent", "GCRSent", "ScheduleSent"]) {
      delete user[key];
    }
    return;
  }
  const {
    whatsappNumber,
    parentWhatsappNumber,
    parentEmail,
    email,
    school,
    location,
    notes,
    timesheetUrl,
    progressTrackerUrl,
    groupSent,
    gcrSent,
    scheduleSent,
    gender,
    subjects,
    helpWanted,
    heardAbout,
    scoreAStar,
  } = fields;
  // TKT-0319: intake answers. Free text, trimmed and length-capped like the public intake form.
  const text = (v, max) => String(v ?? "").trim().slice(0, max);
  if (gender !== undefined) user.Gender = text(gender, 20);
  if (subjects !== undefined) user.Subjects = text(subjects, 800);
  if (helpWanted !== undefined) user.HelpWanted = text(helpWanted, 100);
  if (heardAbout !== undefined) user.HeardAbout = text(heardAbout, 60);
  if (scoreAStar !== undefined) user.ScoreAStar = text(scoreAStar, 10);
  if (whatsappNumber !== undefined) user.WhatsAppNumber = formatInternationalNumber(whatsappNumber) || "";
  if (parentWhatsappNumber !== undefined) user.ParentWhatsAppNumber = formatInternationalNumber(parentWhatsappNumber) || "";
  // Optional, Management-only (edited via EditAccountForm same as
  // ParentWhatsAppNumber), format validated client-side only (type="email"
  // input), matching how the Student's own Email field is validated below.
  if (parentEmail !== undefined) user.ParentEmail = parentEmail || "";
  if (email !== undefined) user.Email = email || "";
  if (school !== undefined) user.School = school || "";
  if (location !== undefined) user.Location = location || "";
  if (notes !== undefined) user.Notes = notes || "";
  if (timesheetUrl !== undefined) user.TimesheetURL = timesheetUrl || "";
  if (progressTrackerUrl !== undefined) user.ProgressTrackerURL = progressTrackerUrl || "";
  if (groupSent !== undefined) user.GroupSent = Boolean(groupSent);
  if (gcrSent !== undefined) user.GCRSent = Boolean(gcrSent);
  if (scheduleSent !== undefined) user.ScheduleSent = Boolean(scheduleSent);
}

// TKT-0319: a Student's Referrer works like a class Instructor: plain text (ReferrerName) or a link
// to any existing account (ReferrerUserID). A linked account's current name is stored in
// ReferrerName on every write. Typing a name without a link clears the link.
// Returns null (nothing sent), { error }, or { name, userId } (name undefined = keep the text).
async function resolveReferrer({ userId, name, lookup, selfId }) {
  if (userId === undefined && name === undefined) return null;
  if (userId) {
    if (userId === selfId) return { error: "referrerUserId cannot be the account itself." };
    const target = await lookup(userId);
    if (!target) return { error: "referrerUserId must be an existing account." };
    return { name: target.Name, userId };
  }
  return { name: name === undefined ? undefined : String(name ?? "").trim().slice(0, 120), userId: "" };
}

// Management creates any account type directly from the Accounts tab.
// Student/Teacher/Staff created here start fresh (no linked Trial/Interview
// record, no invoice carry-over), that history only exists via /api/convert.
// body: { userType, name, studentIds?: [] (Parent), role? (Teacher/Staff/
//         Ambassador job title, free text), passportNumber? (Teacher/Staff/
//         Ambassador), whatsappNumber?, email? (Teacher/Staff/Ambassador,
//         Student's own WhatsApp/Email are separate fields, set via the
//         Student-only extras below), workFolderUrl?, timesheetUrl? (Staff
//         only, Work Folder/Timesheet are Staff account attributes, not
//         tied to a Service), course?, batch?, department? (Staff only, Teacher/
//         Ambassador get a fixed value), timezone?, currency? (every type,
//         defaults to "INR"), Student only: gender?, subjects?, helpWanted?, heardAbout?,
//         scoreAStar?, referrerName?, referrerUserId? (link to any existing account) }
export async function POST(req) {
  const { session, error } = requireManagement(req);
  if (error) return error;

  const body = await req.json();
  const { userType, name, studentIds, role, passportNumber, course, batch, department, timezone, currency, whatsappNumber, email, workFolderUrl, timesheetUrl } = body;
  if (!userType || !ID_PREFIX[userType]) {
    return NextResponse.json({ error: `userType must be one of ${Object.keys(ID_PREFIX).join(", ")}.` }, { status: 400 });
  }
  if (!name || !name.trim()) {
    return NextResponse.json({ error: "name is required." }, { status: 400 });
  }
  if (userType === "Parent" && (!Array.isArray(studentIds) || studentIds.length === 0)) {
    return NextResponse.json({ error: "at least one studentId is required for a Parent account." }, { status: 400 });
  }
  if (timezone !== undefined && !isValidTimezone(timezone)) {
    return NextResponse.json({ error: "timezone is not a recognized IANA timezone." }, { status: 400 });
  }
  if (userType === "Staff" && department && !DEPARTMENTS.includes(department)) {
    return NextResponse.json({ error: `department must be one of ${DEPARTMENTS.join(", ")}.` }, { status: 400 });
  }
  if (currency !== undefined && !CURRENCIES.includes(currency)) {
    return NextResponse.json({ error: `currency must be one of ${CURRENCIES.join(", ")}.` }, { status: 400 });
  }

  const db = await readDB();
  const userId = await nextId(db, ID_PREFIX[userType]);
  const user = { UserID: userId, UserType: userType, Name: name, Status: "Active" };
  if (userType === "Parent") user.StudentIDs = studentIds;
  if (["Staff", "Teacher", "Ambassador"].includes(userType)) {
    user.Timezone = normalizeTimezone(timezone);
  }
  if (userType === "Student") {
    user.Course = course || "";
    user.Timezone = normalizeTimezone(timezone);
  }
  applyBatch(user, userType, batch);
  applyDepartment(user, userType, department);
  applyRole(user, userType, role);
  applyPassportNumber(user, userType, passportNumber);
  applyTitle(user, userType, body.title);
  applyWhatsAppNumber(user, userType, whatsappNumber);
  applyEmail(user, userType, email);
  applyCurrency(user, currency);
  applyStaffExtras(user, userType, { workFolderUrl, timesheetUrl });
  applyStudentExtras(user, userType, body);
  if (userType === "Student") {
    const ref = await resolveReferrer({ userId: body.referrerUserId, name: body.referrerName, lookup: async (id) => db.users.find((u) => u.UserID === id), selfId: userId });
    if (ref?.error) return NextResponse.json({ error: ref.error }, { status: 400 });
    if (ref) {
      user.ReferrerName = ref.name ?? "";
      user.ReferrerUserID = ref.userId;
    }
  }

  // TKT-0207: auto-generate both real Drive files for a directly-created
  // Student, same as the conversion path in api/convert/route.js. A caller
  // that already passed timesheetUrl (applyStaffExtras/applyStudentExtras
  // above) keeps that value -- this only fills in what's still missing.
  if (userType === "Student") {
    if (!user.TimesheetURL) {
      try {
        const ts = await createTimesheet({ name: user.Name, batch: user.Batch || "", accountId: userId });
        user.TimesheetURL = ts.url;
      } catch (e) {
        console.error("users POST: auto Timesheet generation failed", e);
      }
    }
    if (!user.ProgressTrackerURL) {
      try {
        const pt = await createProgressTracker({ name: user.Name, batch: user.Batch || "", accountId: userId });
        user.ProgressTrackerURL = pt.url;
      } catch (e) {
        console.error("users POST: auto Progress Tracker generation failed", e);
      }
    }
  }

  const username = makeUsername(name, db);
  const password = generatePassword();
  db.users.push(user);
  db.credentials.push({ UserID: userId, Username: username, Password: hashPassword(password) });
  await writeDB(db, ["users", "credentials"]);
  // Never log credentials (username/password), the snapshot here is the
  // user record only, which carries no secrets.
  await logAudit({ actorUserId: session.userId, action: "create", entityType: "User", entityId: userId, summary: `Created ${userType} "${name}"`, snapshot: user });
  return NextResponse.json({ user, credentials: { username, password } });
}

// Management edits an account. Every field is optional, only the ones
// present in the body are changed. UserType isn't editable here: conversion
// between types only happens through /api/convert, which handles ID
// reassignment and invoice carry-over that a raw type swap would skip.
// Status here is limited to Active/Inactive, "Converted" is a terminal
// state stamped by /api/convert alongside ConvertedToUserID, and can't be
// set or cleared from this endpoint.
// body: { userId, name?, status?: "Active"|"Inactive", timezone?, course?,
//         role?, passportNumber?, whatsappNumber?, email? (Teacher/Staff/
//         Ambassador, same field names double as Student's own WhatsApp/
//         Email below, routed by UserType), workFolderUrl?, timesheetUrl?
//         (Staff only), batch?, department? (Staff only),
//         currency?, studentIds?: [], username?, password? }
export async function PATCH(req) {
  const { session, error: authError } = requireManagement(req);
  if (authError) return authError;

  const patchBody = await req.json();
  const {
    userId,
    name,
    status,
    timezone,
    course,
    role,
    title,
    enrollAnyService,
    passportNumber,
    batch,
    department,
    currency,
    studentIds,
    username,
    password,
    resetPassword,
    whatsappNumber,
    parentWhatsappNumber,
    parentEmail,
    email,
    school,
    location,
    notes,
    timesheetUrl,
    progressTrackerUrl,
    groupSent,
    gcrSent,
    scheduleSent,
    workFolderUrl,
    gender,
    subjects,
    helpWanted,
    heardAbout,
    scoreAStar,
    referrerName,
    referrerUserId,
  } = patchBody;
  if (
    [
      name,
      status,
      timezone,
      course,
      role,
      title,
      passportNumber,
      batch,
      department,
      currency,
      studentIds,
      username,
      password,
      resetPassword,
      whatsappNumber,
      parentWhatsappNumber,
      parentEmail,
      email,
      school,
      location,
      notes,
      timesheetUrl,
      progressTrackerUrl,
      groupSent,
      gcrSent,
      scheduleSent,
      workFolderUrl,
      gender,
      subjects,
      helpWanted,
      heardAbout,
      scoreAStar,
      referrerName,
      referrerUserId,
      enrollAnyService,
    ].every((v) => v === undefined)
  ) {
    return NextResponse.json({ error: "at least one field to update is required." }, { status: 400 });
  }
  if (name !== undefined && !name.trim()) {
    return NextResponse.json({ error: "name cannot be blank." }, { status: 400 });
  }
  if (status !== undefined && !["Active", "Inactive"].includes(status)) {
    return NextResponse.json({ error: "status must be Active or Inactive." }, { status: 400 });
  }
  if (resetPassword && password !== undefined) {
    return NextResponse.json({ error: "cannot set password and resetPassword together." }, { status: 400 });
  }
  // TKT-0137: one-click "Reset password" row action -- admin no longer has
  // to open Edit and type a new password themselves. A freshly generated
  // password is a brand-new write, not a read-back of the stored hash, so
  // returning it once here is the same disclosure model as account
  // creation (POST above), not a reopening of the plaintext-GET leak fixed
  // in 6b0ea3c.
  const newPassword = resetPassword ? generatePassword() : password;
  if (timezone !== undefined && !isValidTimezone(timezone)) {
    return NextResponse.json({ error: "timezone is not a recognized IANA timezone." }, { status: 400 });
  }
  if (studentIds !== undefined && !Array.isArray(studentIds)) {
    return NextResponse.json({ error: "studentIds must be an array." }, { status: 400 });
  }
  if (username !== undefined && !username.trim()) {
    return NextResponse.json({ error: "username cannot be blank." }, { status: 400 });
  }
  if (password !== undefined && !password.trim()) {
    return NextResponse.json({ error: "password cannot be blank." }, { status: 400 });
  }

  // TKT-0084: targeted fetch of just this one user (+ credentials, if
  // needed) instead of the full readDB() every other route uses, see
  // getUserAndCredentials/saveUserAndCredentials in lib/db.js for why.
  const { user, cred: existingCred } = await getUserAndCredentials(userId);
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  const before = JSON.parse(JSON.stringify(user));
  if (status !== undefined && user.Status === "Converted") {
    return NextResponse.json({ error: "Converted accounts' status can't be edited here." }, { status: 400 });
  }
  if (user.UserType === "Staff" && department && !DEPARTMENTS.includes(department)) {
    return NextResponse.json({ error: `department must be one of ${DEPARTMENTS.join(", ")}.` }, { status: 400 });
  }
  if (currency !== undefined && !CURRENCIES.includes(currency)) {
    return NextResponse.json({ error: `currency must be one of ${CURRENCIES.join(", ")}.` }, { status: 400 });
  }

  let cred;
  if (username !== undefined || newPassword !== undefined) {
    cred = existingCred;
    if (!cred) return NextResponse.json({ error: "No credentials found for this account." }, { status: 404 });
    if (username !== undefined && (await usernameTaken(username, userId))) {
      return NextResponse.json({ error: "username already taken." }, { status: 400 });
    }
  }

  if (name !== undefined) user.Name = name;
  if (status !== undefined) user.Status = status;
  if (timezone !== undefined) user.Timezone = timezone;
  if (course !== undefined) user.Course = course;
  if (role !== undefined) applyRole(user, user.UserType, role);
  if (passportNumber !== undefined) applyPassportNumber(user, user.UserType, passportNumber);
  if (title !== undefined) applyTitle(user, user.UserType, title);
  // TKT-0530: Management marks the few accounts that may be enrolled in any service, whatever it is open to
  if (enrollAnyService !== undefined) { if (enrollAnyService === true) user.EnrollAnyService = true; else delete user.EnrollAnyService; }
  if (whatsappNumber !== undefined) applyWhatsAppNumber(user, user.UserType, whatsappNumber);
  if (email !== undefined) applyEmail(user, user.UserType, email);
  if (studentIds !== undefined) user.StudentIDs = studentIds;
  if (batch !== undefined) applyBatch(user, user.UserType, batch);
  if (department !== undefined) applyDepartment(user, user.UserType, department);
  if (currency !== undefined) applyCurrency(user, currency);
  if (workFolderUrl !== undefined || timesheetUrl !== undefined) applyStaffExtras(user, user.UserType, { workFolderUrl, timesheetUrl });
  applyStudentExtras(user, user.UserType, patchBody);
  if (user.UserType === "Student") {
    const ref = await resolveReferrer({ userId: referrerUserId, name: referrerName, lookup: async (id) => (await getUserAndCredentials(id)).user, selfId: user.UserID });
    if (ref?.error) return NextResponse.json({ error: ref.error }, { status: 400 });
    if (ref) {
      if (ref.name !== undefined) user.ReferrerName = ref.name;
      user.ReferrerUserID = ref.userId;
    }
  }
  if (username !== undefined) cred.Username = username;
  if (newPassword !== undefined) cred.Password = hashPassword(newPassword);
  await saveUserAndCredentials(user, cred);
  // snapshot is the user record only (before/after), credentials
  // (username/password) are never logged, only whether they were touched.
  const credentialsChanged = username !== undefined || newPassword !== undefined;
  await logAudit({
    actorUserId: session.userId,
    action: "edit",
    entityType: "User",
    entityId: user.UserID,
    summary: `Edited ${user.UserType} "${user.Name}"${credentialsChanged ? " (credentials reset)" : ""}`,
    snapshot: { before, after: user },
  });
  return NextResponse.json(
    resetPassword ? { user, credentials: { username: cred.Username, password: newPassword } } : { user }
  );
}

// No delete path existed for a User before this, accounts are normally
// meant to stay forever as billing/attendance history, so this is
// deliberately narrow: it only removes an account that has NO real history
// anywhere (enrollments, invoices, paychecks, attendance, trial/interview
// records, or a Parent still pointing at it as a StudentID). Built for
// cleaning up disposable test accounts created during UI verification,
// anything with real history is refused outright rather than force-deleted.
// body: { userId }
function userHasHistory(db, userId) {
  return (
    db.enrollments.some((e) => e.UserID === userId) ||
    db.invoices.some((i) => i.StudentID === userId) ||
    db.paychecks.some((p) => p.StaffID === userId) ||
    db.attendanceItems.some((a) => a.UserID === userId || a.LoggedBy === userId) ||
    db.trialItems.some((t) => t.TrialAccID === userId) ||
    db.interviewItems.some((i) => i.InterviewAccID === userId) ||
    db.users.some((u) => u.UserType === "Parent" && (u.StudentIDs || []).includes(userId))
  );
}

// body: { userId, force?: boolean }. Default (force omitted/false): unchanged
// behavior, refuses outright if userHasHistory(). force: true (TKT-0278) is
// the new second tier -- cascades through EVERY real reference to this
// account (see lib/accountDeletion.js's own REFERENCING_COLLECTIONS/
// DIRECT_TABLES lists), but only after writing everything about to be
// removed into deleted_account_backups, so it's reversible via
// POST /api/users/restore-deleted, not a one-way door. That backup table
// (data/tmp/migration_deleted_account_backups.sql) must be created in
// Supabase before force is ever used -- if it doesn't exist yet, the
// backup write fails and the whole force-delete aborts before touching
// anything (backup-then-delete ordering, never the other way around).
export async function DELETE(req) {
  const { session, error: authError } = requireManagement(req);
  if (authError) return authError;

  const { userId, force } = await req.json();
  if (!userId) return NextResponse.json({ error: "userId is required." }, { status: 400 });

  const db = await readDB();
  const index = db.users.findIndex((u) => u.UserID === userId);
  if (index === -1) return NextResponse.json({ error: "User not found." }, { status: 404 });
  const user = db.users[index];

  const hasHistory = userHasHistory(db, userId);
  if (hasHistory && !force) {
    return NextResponse.json(
      { error: "This account has real history (enrollment, billing, attendance, or a Parent link) and can't be deleted.", hasHistory: true },
      { status: 400 }
    );
  }

  let backupId = null;
  if (force) {
    const { snapshot, parentsToClean } = await gatherAccountRelatedRecords(db, userId);
    const credential = db.credentials.find((c) => c.UserID === userId);
    snapshot.users = [user];
    if (credential) snapshot.credentials = [credential];
    // Backup MUST succeed before anything is deleted -- if this throws
    // (e.g. the migration hasn't been run yet), the route's own unhandled
    // rejection returns a 500 and nothing below has run, per Next.js route
    // handler semantics.
    backupId = await writeDeletionBackup({
      userId,
      userName: user.Name,
      userType: user.UserType,
      snapshot,
      deletedBy: session.userId,
    });
    await deleteGatheredRecords(snapshot, parentsToClean, userId, (deletions) => deleteRecords(db, deletions));
    if (parentsToClean.length > 0) {
      await writeDB(db, ["users"]);
    }
  }

  const [deletedUser] = db.users.splice(index, 1);
  const credIndex = db.credentials.findIndex((c) => c.UserID === userId);
  const deletedCred = credIndex !== -1 ? db.credentials.splice(credIndex, 1)[0] : null;

  await deleteRecords(db, [
    { collection: "users", ids: [userId] },
    ...(deletedCred ? [{ collection: "credentials", ids: [deletedCred.UserID] }] : []),
  ]);
  await logAudit({
    actorUserId: session.userId,
    action: "delete",
    entityType: "User",
    entityId: userId,
    summary: force ? `Force-deleted ${deletedUser.UserType} "${deletedUser.Name}" (cascade, backup ${backupId})` : `Deleted ${deletedUser.UserType} "${deletedUser.Name}"`,
    snapshot: deletedUser,
  });

  return NextResponse.json({ ok: true, backupId });
}
