import { describe, expect, it } from "vitest";
import { startAgainInitial, actionPatch, appliesTo, enrollmentState, failureMessage, pickService, ratesFor } from "./enrollLogic";
import type { ServiceRecord } from "@/ui2/queries/types";

const svc: ServiceRecord = {
  ServiceID: "S1", Name: "Physics", Type: "Course", Group: ["Student", "Teacher"],
  OptionalComponents: [{ ComponentID: "C", Batches: [
    { BatchID: "B1", BatchName: "B14", Rates: [{ RateID: "R1", Currency: "INR", Rate: 5000, Group: "" }, { RateID: "R2", Currency: "INR", Rate: 3000, Group: "Teacher" }] },
    { BatchID: "B2", BatchName: "B15", Rates: [{ RateID: "R3", Currency: "SAR", Rate: 200 }] },
  ] }],
};

describe("enrollment form rules", () => {
  it("a rate reserved for Teachers is hidden from a Student", () => {
    expect(ratesFor(svc, "B1", "Student").map((r) => r.RateID)).toEqual(["R1"]);
    expect(ratesFor(svc, "B1", "Teacher").map((r) => r.RateID)).toEqual(["R1", "R2"]);
  });
  it("picking a service selects its first batch and clears the rate", () => {
    expect(pickService([svc], "S1")).toEqual({ serviceId: "S1", batchId: "B1", rateId: "" });
    expect(pickService([svc], "NOPE")).toEqual({ serviceId: "NOPE", batchId: "", rateId: "" });
  });
  it("failure message lists each service with its reason", () => {
    expect(failureMessage([{ serviceId: "S1", message: "Already enrolled" }], 2, () => "Physics")).toBe("1 of 2 enrollment(s) failed — Physics: Already enrolled");
  });
});

describe("enrollment state (TKT-0517)", () => {
  const today = "2026-12-05";
  it("active, paused, ended", () => {
    expect(enrollmentState({}, today)).toBe("active");
    expect(enrollmentState({ PausedAt: "2026-12-05" }, today)).toBe("paused");
    expect(enrollmentState({ PausedAt: "2026-12-06" }, today)).toBe("active");
    expect(enrollmentState({ PausedAt: "", EndDate: "2026-12-04" }, today)).toBe("ended");
    expect(enrollmentState({ PausedAt: "2026-11-01", EndDate: "2026-12-04" }, today)).toBe("ended");
    expect(enrollmentState({ EndDate: "2026-12-05" }, today)).toBe("ended"); // ending today reads as ended at once
    expect(enrollmentState({ EndDate: "2026-12-06" }, today)).toBe("active");
  });
  it("actions", () => {
    expect(actionPatch("pause", today)).toEqual({ pausedAt: today });
    expect(actionPatch("resume", today)).toEqual({ pausedAt: "" });
    expect(actionPatch("end", today)).toEqual({ endDate: today });
    expect(appliesTo("pause", "paused")).toBe(false);
    expect(appliesTo("resume", "paused")).toBe(true);
    expect(appliesTo("end", "ended")).toBe(false);
  });
});

describe("rates for a flagged account (TKT-0530)", () => {
  const svc = { ServiceID: "S", OptionalComponents: [{ Batches: [{ BatchID: "B", Rates: [{ RateID: "R1", Currency: "USD", Rate: 7, Group: "Staff" }, { RateID: "R2", Currency: "USD", Rate: 9, Group: "" }] }] }] } as never;
  it("an unflagged teacher does not see a Staff-only rate", () => expect(ratesFor(svc, "B", "Teacher").map((r) => r.RateID)).toEqual(["R2"]));
  it("a flagged account sees every rate", () => expect(ratesFor(svc, "B", "Teacher", true).map((r) => r.RateID)).toEqual(["R1", "R2"]));
});

describe("start again (TKT-0515)", () => {
  it("builds the sheet start from an ended enrollment, starting today", () => {
    expect(startAgainInitial({ UserID: "U1", ServiceID: "S1", BatchID: "B1", RateID: "R1" }, "2026-12-05")).toEqual({ userId: "U1", serviceId: "S1", batchId: "B1", rateId: "R1", startDate: "2026-12-05" });
    expect(startAgainInitial({ UserID: "U1", ServiceID: "S1" }, "2026-12-05")).toMatchObject({ batchId: "", rateId: "" });
  });
});
