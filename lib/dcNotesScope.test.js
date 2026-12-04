import test from "node:test";
import assert from "node:assert/strict";
import { enrolledScopeKeys, mayView, scopeKey } from "./dcNotesScope.js";

test("course and subject spellings meet in one key", () => {
  assert.equal(scopeKey("AS Level", "Mathematics: Pure 1"), scopeKey("A-Level", "Mathematics"));
  assert.equal(scopeKey("IGCSE", "Information & Communication Technology"), "igcse ict");
  assert.notEqual(scopeKey("IGCSE", "Biology"), scopeKey("A-Level", "Biology"));
});

const services = [{ ServiceID: "S1", Course: "IGCSE", SubjectName: "Biology" }, { ServiceID: "S2", Course: "AS Level", SubjectName: "Physics" }, { ServiceID: "S3", Course: "IGCSE", SubjectName: "Chemistry" }];
const enrollments = [
  { UserID: "STU-1", ServiceID: "S1" },
  { UserID: "STU-1", ServiceID: "S3", EndDate: "2020-01-01" },   // ended
  { UserID: "STU-1", ServiceID: "S2", StartDate: "2999-01-01" },  // not started
  { UserID: "STU-2", ServiceID: "S2" },
];

test("only live enrollments count", () => {
  assert.deepEqual([...enrolledScopeKeys("STU-1", enrollments, services, "2026-12-04")], ["igcse biology"]);
  assert.deepEqual([...enrolledScopeKeys("STU-2", enrollments, services, "2026-12-04")], ["a levels physics"]);
  assert.equal(enrolledScopeKeys("STU-9", enrollments, services).size, 0);
});

test("who may see an item", () => {
  const bio = { scope: "igcse biology" };
  assert.equal(mayView(bio, new Set(["igcse biology"])), true);
  assert.equal(mayView(bio, new Set(["a levels physics"])), false);
  assert.equal(mayView(bio, null), true);                       // Management
  assert.equal(mayView({}, new Set(["igcse biology"])), false);  // no subject set: Management only
  assert.equal(mayView({ scope: "management" }, new Set(["management"])), false);
  assert.equal(mayView({ scope: "management" }, null), true);
});
