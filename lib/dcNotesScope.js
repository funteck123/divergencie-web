// TKT-0509: who may see a Study Resources item. An item belongs to one subject of one course (for example IGCSE Biology). A student, teacher or ambassador sees it only when
// they have an enrollment that is live today in a service of that subject, the same rule the Question Solver uses for its papers. Management sees everything. An item with no
// subject set, or marked "management", is for Management only. The matching words come from lib/solverLevels.js so both places agree on what "A-Level" and "A2 Level" mean.
import { boardKeyOf, subjectKeyOf } from "./solverLevels.js";

export const MANAGEMENT_ONLY = "management";

/** "igcse biology", "a levels computer science": the key a service and an item must share. */
export const scopeKey = (course, subjectName) => `${boardKeyOf(course)} ${subjectKeyOf(subjectName)}`;

const liveToday = (e, today) => !(e.StartDate && e.StartDate > today) && !(e.EndDate && e.EndDate < today);

/** The set of scope keys a person may see, from their enrollments and the services list. */
export function enrolledScopeKeys(userId, enrollments, services, today = new Date().toISOString().slice(0, 10)) {
  const live = new Set((enrollments || []).filter((e) => e.UserID === userId && liveToday(e, today)).map((e) => e.ServiceID));
  const keys = new Set();
  for (const s of services || []) if (live.has(s.ServiceID) && s.Course && s.SubjectName) keys.add(scopeKey(s.Course, s.SubjectName));
  return keys;
}

/** May this person see this item? `keys` is null for Management. */
export const mayView = (item, keys) => keys === null || (!!item.scope && item.scope !== MANAGEMENT_ONLY && keys.has(item.scope));
