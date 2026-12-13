// Who may read one person's saved work in the Question Solver (their attempt list, mistakes, answers and drawings): that person, their parent,
// teachers and Management. The score graphs and the leaderboard are not "saved work" and stay open to everyone signed in.
export async function mayReadSavedWork(session, account, loadUsers = async () => (await (await import("./db.js")).readCollections(["users"])).users) { // the database is loaded on first use: it connects when imported
  if (session.userId === account || session.userType === "Teacher" || session.userType === "Management") return true;
  if (session.userType !== "Parent") return false;
  const parent = (await loadUsers())?.find((u) => u.UserID === session.userId);
  return Boolean(parent?.StudentIDs?.includes(account));
}

/** The pass-through to the PC service: a path that would arrive there as something else, or as a guarded read, is refused. */
export function refusedPassThrough(subPath) {
  let target;
  try { target = new URL(`http://pc/api/${subPath}`).pathname; } catch { return true; }
  if (target !== `/api/${subPath}`) return true; // "..", "?", spaces and the like
  if (/^\/api\/(progress|attempts|mistakes|question-responses)/.test(target)) return true; // answered by the website only (lib/solverScores.js)
  return (target.startsWith("/api/self-marked") && subPath !== "self-marked") || (target.startsWith("/api/teacher-check") && subPath !== "teacher-check");
}
