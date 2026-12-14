// Which view choices follow a person's account to every device (owner, 14 Dec 2026), and how a change is checked and merged. Pure, so it is tested alone.
// Anything else is refused: this store is for small view choices, never for data.
const PREFIXES = ["u2-default-view:", "u2.groupDefault:", "u2-quiz-layout"];
export const MAX_KEYS = 200;
const MAX_KEY = 120;
const MAX_VALUE = 200;

export const isPrefKey = (key) => typeof key === "string" && key.length <= MAX_KEY && PREFIXES.some((p) => key.startsWith(p));

/** { key: "text" | null } -> the same object when every entry is allowed, else { error }. null removes a choice. */
export function cleanChanges(changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return { error: "changes must be an object." };
  const entries = Object.entries(changes);
  if (entries.length === 0 || entries.length > 50) return { error: "send between 1 and 50 changes." };
  for (const [key, value] of entries) {
    if (!isPrefKey(key)) return { error: `"${String(key).slice(0, 40)}" is not a saved view choice.` };
    if (value !== null && (typeof value !== "string" || value.length > MAX_VALUE)) return { error: `the value for "${key}" must be text of at most ${MAX_VALUE} characters, or null.` };
  }
  return { changes: Object.fromEntries(entries) };
}

/** The saved choices after the changes: null or empty text removes one; stored keys that are no longer allowed are dropped; at most MAX_KEYS are kept. */
export function mergePrefs(current, changes) {
  const out = {};
  for (const [k, v] of Object.entries(current || {})) if (isPrefKey(k) && typeof v === "string" && v) out[k] = v;
  for (const [k, v] of Object.entries(changes || {})) {
    if (v === null || v === "") delete out[k];
    else out[k] = v;
  }
  return Object.fromEntries(Object.entries(out).slice(0, MAX_KEYS));
}
