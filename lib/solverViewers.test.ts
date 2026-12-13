import { describe, expect, it } from "vitest";
import { mayReadSavedWork, refusedPassThrough } from "./solverViewers.js";

const users = async () => [{ UserID: "PAR-1", StudentIDs: ["STU-1"] }];

describe("mayReadSavedWork", () => {
  it.each([
    ["STU-1", "Student", true], ["STU-2", "Student", false], ["PAR-1", "Parent", true], ["PAR-2", "Parent", false],
    ["TCH-1", "Teacher", true], ["MGT-1", "Management", true], ["STF-1", "Staff", false], ["TRL-1", "Trial", false],
  ])("%s (%s) reading STU-1's work: %s", async (userId, userType, ok) => {
    expect(await mayReadSavedWork({ userId, userType }, "STU-1", users)).toBe(ok);
  });
});

describe("refusedPassThrough", () => {
  it.each(["question-responses", "question-responsesx", "progress/", "progressx", "mistakes-x", "attempts", "self-marked-x", "self-marked/", "teacher-checkx", "library/../question-responses", "library/%2e%2e/progress", "a?b", "a b"])("refuses %j", (p) => expect(refusedPassThrough(p)).toBe(true));
  it.each(["library", "self-marked", "teacher-check", "question-image", "fetch-and-digitize", "digitize-structured", "grade-structured-question", "yearly-library", "pdf", "search"])("lets %j through", (p) => expect(refusedPassThrough(p)).toBe(false));
});
