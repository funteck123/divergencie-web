"use client";

import { useState } from "react";
import { prefersNewUi, newUiHome } from "./uiPreference";

const KEY = "dcp1_user";
const IMPERSONATOR_KEY = "dcp1_impersonator";

export function getCurrentUser() {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setCurrentUser(user) {
  localStorage.setItem(KEY, JSON.stringify(user));
}

// Mirrors the server's impersonatorUserId session claim (see
// lib/session.js's impersonationCookieFor) purely so DashboardShell can
// show a "you're logged in as X — Stop impersonating" banner client-side.
// This is a UI convenience only, never trusted for auth: the httpOnly
// cookie is what the server actually checks on every request.
export function getImpersonatorInfo() {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(IMPERSONATOR_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setImpersonatorInfo(info) {
  if (info) localStorage.setItem(IMPERSONATOR_KEY, JSON.stringify(info));
  else localStorage.removeItem(IMPERSONATOR_KEY);
}

// localStorage only ever drove the UI (which dashboard to render) — the
// actual session cookie is httpOnly and cleared server-side via POST
// /api/logout. Clearing localStorage without that call would leave a valid
// cookie behind (the API would still authenticate the old session).
export function logout() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(IMPERSONATOR_KEY);
  fetch("/api/logout", { method: "POST" }).catch(() => {});
}

export function roleHomePath(userType) {
  // 1 Jan 2027 (owner): every student has the one page, whatever UI preference is saved.
  if (userType === "Student") return "/student";
  // New UI (Beta, TKT-0322): an account that opted in lands there. Classic is the default for everyone.
  if (prefersNewUi({ ...getCurrentUser(), UserType: userType })) return newUiHome();
  switch (userType) {
    case "Management":
      return "/dashboard/management";
    case "TrialAcc":
      return "/dashboard/trial";
    case "TeacherInterviewAcc":
    case "StaffInterviewAcc":
    case "AmbassadorInterviewAcc":
      return "/dashboard/interview";
    case "Teacher":
      return "/dashboard/teacher";
    case "Staff":
      return "/dashboard/staff";
    case "Parent":
      return "/dashboard/parent";
    case "Ambassador":
      return "/dashboard/ambassador";
    default:
      return "/";
  }
}

// A Service's Group is an array of the account types it's open to (Student,
// Teacher, Staff, Management, Parent, Ambassador) — gates who can see/book
// it. Legacy single-string values and the old "Both" shorthand (=
// Student+Teacher) still normalize correctly.
export function normalizeGroup(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw === "Both") return ["Student", "Teacher"];
  return [raw || "Student"];
}

export function groupMatches(serviceGroup, requiredGroup) {
  return normalizeGroup(serviceGroup).includes(requiredGroup);
}

// One color per account-type Group, for Management's admin Schedule
// calendar (see components/ScheduleCalendar.jsx's colorByGroup prop) — a
// Service open to multiple Groups at once ("Both" = Student+Teacher, or any
// custom multi-Group combination) renders as a hard-split multi-color chip
// via groupGradient below, one color band per Group.
export const GROUP_COLORS = {
  Student: "#3b82f6",
  Teacher: "#22c55e",
  Staff: "#f59e0b",
  Ambassador: "#a855f7",
  Management: "#ef4444",
  Parent: "#14b8a6",
};

export function groupGradient(groups) {
  const list = groups && groups.length ? groups : ["Student"];
  const colors = list.map((g) => GROUP_COLORS[g] || "#6b7280");
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  const stops = colors.flatMap((c, i) => [`${c} ${i * step}%`, `${c} ${(i + 1) * step}%`]).join(", ");
  return `linear-gradient(90deg, ${stops})`;
}

// Maps an account to the Group bucket it belongs in for Service/Enrollment
// eligibility. Teacher and Staff are separate UserTypes, so this is just
// the account's own type.
export function roleGroupOf(user) {
  return user.UserType;
}

// TKT-0027: today's date as "YYYY-MM-DD" (local calendar day, not UTC —
// matches how ScheduleItem.Date is already stored/compared everywhere
// else, e.g. lib/scheduleGen.js's own fmtDate) — the shared "hide past
// schedule/attendance entries by default" cutoff used across every
// dashboard's schedule list (Teacher/Student/Staff/Ambassador/Parent/
// Management).
export function todayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// TKT-0279: "yyyy-mm-dd" for N days before today, for the schedule table's
// "Last N days" range presets.
export function daysAgoStr(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Click-to-sort for any list of plain objects. Pass keys directly present on
// the items (add synthetic ones, e.g. `_period`, before sorting composite
// values like Year+Month).
export function useSort(items, initialKey, initialDir = "asc") {
  const [sortKey, setSortKey] = useState(initialKey);
  const [sortDir, setSortDir] = useState(initialDir);

  function toggleSort(key) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const sorted = [...items].sort((a, b) => {
    let av = a[sortKey];
    let bv = b[sortKey];
    if (typeof av === "string") av = av.toLowerCase();
    if (typeof bv === "string") bv = bv.toLowerCase();
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  return { sorted, sortKey, sortDir, toggleSort };
}

export async function api(path, options = {}) {
  // TKT-0199: a FormData body (file upload) must NOT get a manual
  // Content-Type -- fetch sets one itself with the correct multipart
  // boundary. Forcing application/json here would silently break the
  // server's req.formData() parse.
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const res = await fetch(path, {
    headers: isFormData ? {} : { "Content-Type": "application/json" },
    ...options,
  });
  // A 401 means the session cookie is missing/expired even though stale
  // localStorage still thinks we're logged in (e.g. cookie expired after 7
  // days) — without this, every dashboard would hang on "Loading…" forever
  // since load() calls aren't wrapped in try/catch. Bounce to login instead.
  //
  // TKT-0023: /api/login itself is the one exception — its 401 means "wrong
  // username/password", not "your session died" (there was never a session
  // to expire). Without this carve-out, a wrong-password attempt hit this
  // branch, wiped localStorage, force-navigated to /login, and returned a
  // Promise that never resolves — so the login form's own catch(err) never
  // ran and "Invalid username or password" was never shown; the page just
  // silently reloaded itself with the form cleared.
  if (res.status === 401 && path !== "/api/login" && typeof window !== "undefined") {
    localStorage.removeItem(KEY);
    window.location.href = "/login";
    return new Promise(() => {}); // navigation is in flight; never resolve
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request to ${path} failed`);
  }
  return data;
}

// A single rate's display string — shared by formatRates (every rate a
// Service offers, for Management's own view) and any caller that already
// knows which ONE rate applies (e.g. a user's own enrollment). Description
// (e.g. "B14 INR", "Teacher") is an internal Management label for telling
// rates apart when picking one — not meant for a Student/Parent/Teacher/
// Staff/Ambassador's own view of their own enrollment, so it's opt-in.
export function formatRate(r, { showDescription = false } = {}) {
  if (!r) return "—";
  return showDescription && r.Description ? `${r.Currency} ${r.Rate} (${r.Description})` : `${r.Currency} ${r.Rate}`;
}

// A Batch can offer more than one currency (batch.Rates: [{Currency, Rate}]).
// Shows EVERY rate — only appropriate for Management's own view of a Batch;
// an enrolled user should only ever see the one rate they're actually
// enrolled at (see formatRate above).
export function formatRates(rates) {
  const list = Array.isArray(rates) && rates.length > 0 ? rates : [{ Currency: "INR", Rate: 0 }];
  return list.map((r) => formatRate(r, { showDescription: true })).join(" / ");
}
