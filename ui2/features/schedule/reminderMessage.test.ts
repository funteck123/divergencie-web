import { describe, expect, it } from "vitest";
import { reminderMessage } from "./reminderMessage";
import type { ScheduleItem } from "@/ui2/queries/types";

const BODY = "Hi [student name]! 👋\n\nToday's classes (IST):\n🧪 [time]: [subject] with [teacher]\n⚛️ [time]: [subject] with [teacher]\n\nSee you in class! 💪";
const s = (time: string, name: string, who: string) => ({ ScheduleID: name, Date: "2026-12-02", Time: time, Timezone: "Asia/Kolkata", ServiceName: name, Facilitator: who }) as ScheduleItem;

describe("reminderMessage (TKT-0485)", () => {
  it("one line per session, each with the template's own picture in turn, in IST", () => {
    const m = reminderMessage(BODY, [s("17:30", "Biology", "Harem"), s("19:30", "Physics", "Akhtar"), s("20:30", "Maths", "")], "2026-12-02", "2026-12-02");
    expect(m).toContain("🧪 17:30: Biology with Harem\n⚛️ 19:30: Physics with Akhtar\n🧪 20:30: Maths with your teacher\n");
    expect(m).toContain("Hi everyone!");
    expect(m).toContain("Today's classes");
    expect(m.endsWith("See you in class! 💪")).toBe(true);
  });
  it("names the day when it is not today, and converts a time from another zone", () => {
    const x = { ...s("12:00", "Maths", "A"), Timezone: "Asia/Kuala_Lumpur" } as ScheduleItem;
    const m = reminderMessage(BODY, [x], "2026-12-02", "2026-12-05");
    expect(m).toContain("Classes on 2026-12-02 (IST):");
    expect(m).toContain("09:30: Maths");
    expect(m).not.toContain("[");
  });
});
