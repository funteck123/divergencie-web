// Ticked topics of the Syllabus Viewer (table syllabus_completions), one row per student, subject and topic.
// Moved from prototypes/syllabus-digitizer/progress.mjs so the website answers without the PC.
import { createClient } from "@supabase/supabase-js";

const TABLE = "syllabus_completions";

let client = null;
function getClient() {
  if (client) return client;
  const url = process.env.V7_SUPABASE_URL;
  const key = process.env.V7_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export class ProgressUnavailableError extends Error {}

function requireClient() {
  const c = getClient();
  if (!c) throw new ProgressUnavailableError("Supabase credentials not configured (V7_SUPABASE_URL / V7_SUPABASE_SERVICE_ROLE_KEY).");
  return c;
}

export async function markTopicCompleted({ accountId, accountName, subject, nodeKey, nodeLabel }) {
  const c = requireClient();
  // upsert + ignoreDuplicates so re-marking an already-completed topic is
  // a silent no-op, not a second row and not a changed completed_at.
  const { error } = await c
    .from(TABLE)
    .upsert(
      { account_id: accountId, account_name: accountName || null, subject, node_key: nodeKey, node_label: nodeLabel },
      { onConflict: "account_id,subject,node_key", ignoreDuplicates: true }
    );
  if (error) throw new Error(`Could not save topic completion: ${error.message}`);
}

export async function unmarkTopicCompleted({ accountId, subject, nodeKey }) {
  const c = requireClient();
  const { error } = await c.from(TABLE).delete().match({ account_id: accountId, subject, node_key: nodeKey });
  if (error) throw new Error(`Could not remove topic completion: ${error.message}`);
}

export async function getProgressForAccount(accountId) {
  const c = requireClient();
  const { data, error } = await c
    .from(TABLE)
    .select("subject, node_key, node_label, completed_at")
    .eq("account_id", accountId)
    .order("completed_at", { ascending: true });
  if (error) throw new Error(`Could not load progress: ${error.message}`);
  return data;
}

export async function getAllProgress() {
  const c = requireClient();
  const { data, error } = await c
    .from(TABLE)
    .select("account_id, account_name, subject, node_key, completed_at")
    .order("completed_at", { ascending: true });
  if (error) throw new Error(`Could not load progress: ${error.message}`);
  return data;
}

function displayName(accountId, accountName) {
  return accountName || accountId;
}

// Ranked by total distinct topics completed -- there's no "average score"
// concept here (no grading), so unlike MCQ this is a single ranking, not
// two, at every tier. Three tiers -- overall / subject / chapter -- see
// planning/mcq-digitizer-integration-plan.md's architecture writeup.
// "Chapter" is free here, unlike MCQ: node_key is a dot-path
// ("0", "0.1", "0.1.2", ...) built by index.html's renderTopicNodes, so
// its first segment IS the top-level chapter node -- no title-parsing
// needed the way MCQ's opaque Drive-file paperId required.
function rank(rows) {
  const byAccount = new Map();
  for (const row of rows) {
    if (!byAccount.has(row.account_id)) {
      byAccount.set(row.account_id, { accountId: row.account_id, name: displayName(row.account_id, row.account_name), topicsCompleted: 0 });
    }
    byAccount.get(row.account_id).topicsCompleted += 1;
  }
  return [...byAccount.values()].sort((a, b) => b.topicsCompleted - a.topicsCompleted);
}

function groupBy(rows, keyFn) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (key == null) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function chapterOf(nodeKey) {
  return String(nodeKey || "").split(".")[0] || null;
}

export async function getLeaderboard() {
  const c = requireClient();
  const { data, error } = await c.from(TABLE).select("account_id, account_name, subject, node_key");
  if (error) throw new Error(`Could not load leaderboard: ${error.message}`);

  const overall = rank(data);

  const bySubject = {};
  for (const [subject, rows] of groupBy(data, (r) => r.subject)) {
    bySubject[subject] = rank(rows);
  }

  const byChapter = {};
  for (const [subject, subjectRows] of groupBy(data, (r) => r.subject)) {
    const chapterGroups = groupBy(subjectRows, (r) => chapterOf(r.node_key));
    if (chapterGroups.size === 0) continue;
    byChapter[subject] = {};
    for (const [chapter, rows] of chapterGroups) {
      byChapter[subject][chapter] = rank(rows);
    }
  }

  return { overall, bySubject, byChapter };
}
