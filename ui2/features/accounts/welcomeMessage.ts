import { greetingForTimezone } from "@/lib/billing";
import { normalizeTimezone } from "@/lib/timezones";
import type { UserRecord } from "@/ui2/queries/types";

// TKT-0435: the message Management pastes (WhatsApp, email) to give a new person their DC Portal link, username and password. Same style as the invoice
// message in billingLogic.ts: plain text, a greeting for the person's time zone, a header line, then the details. Only what the portal really has is promised.

/** One line about the person's first look at their own page, for the kind of account they have. */
export function firstLookStep(userType: string): string {
  switch (userType) {
    case "Student":
      return "Check your Schedule for your next class, then open Resources for recordings and practice.";
    case "Parent":
      return "Check your child's Schedule and My Invoices.";
    case "Teacher":
    case "Staff":
      return "Check your Schedule and your Guides.";
    default:
      return "Have a look around your page; everything you need is there.";
  }
}

/** The closing line of the welcome message. A student is spoken to directly; everyone else (teachers, staff, parents) helps students. Change it here, in one place. */
export function closingLine(userType: string): string {
  return userType === "Student" ? "Welcome to the team. Let us help you achieve your A*!" : "Welcome to the team. Let us help students achieve A*!";
}

export function buildWelcomeMessage(user: Pick<UserRecord, "Name" | "UserID" | "UserType" | "Timezone">, creds: { username: string; password?: string }, origin: string, now: Date = new Date()): string {
  return [
    `${greetingForTimezone(normalizeTimezone(user.Timezone), now)}! Welcome to DivergenCIE. 😊`,
    "",
    "Your DC Portal account is ready.",
    "",
    "DivergenCIE Account Details",
    "",
    `Name: ${user.Name || user.UserID}`,
    `Account type: ${user.UserType}`,
    `Portal link: ${origin}/login`,
    `Username: ${creds.username}`,
    creds.password ? `Password: ${creds.password}` : "Password: the one we gave you before. If you cannot find it, tell us and we will send a new one.",
    "",
    "First steps:",
    "1. Open the portal link and sign in with the details above.",
    `2. ${firstLookStep(user.UserType)}`,
    "3. Press Report an Issue at the top of any page if something looks wrong. We read every one.",
    "",
    closingLine(user.UserType),
    "",
    "The DivergenCIE Team",
  ].join("\n");
}
