import { createClient } from "@supabase/supabase-js";
import { mergePrefs } from "./preferenceRules.js";

// Each person's saved view choices, one small JSON file per account in the private "whiteboards" storage bucket (no database table, nothing else reads it).
// The storage CDN can serve a file it has already served for minutes after it changed, so every read carries a throwaway query value.
const BUCKET = "whiteboards";
const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
let sb;
const client = () => (sb ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
  global: { fetch: (url, opts = {}) => { const u = String(url); const get = !opts.method || opts.method === "GET"; return fetch(get && u.includes("/storage/v1/object/") ? `${u}${u.includes("?") ? "&" : "?"}cb=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` : url, { ...opts, cache: "no-store" }); } },
}));
const pathFor = (userId) => (SAFE_ID.test(String(userId)) ? `_prefs/${userId}.json` : null);

export async function readPrefs(userId) {
  const path = pathFor(userId);
  if (!path) return {};
  const { data, error } = await client().storage.from(BUCKET).download(path);
  if (error || !data) return {}; // no file yet
  try { return mergePrefs(JSON.parse(await data.text()), {}); } catch { return {}; }
}

/** Applies the (already checked) changes and returns what is saved now. */
export async function changePrefs(userId, changes) {
  const path = pathFor(userId);
  if (!path) throw new Error("bad account id");
  const next = mergePrefs(await readPrefs(userId), changes);
  const { error } = await client().storage.from(BUCKET).upload(path, Buffer.from(JSON.stringify(next)), { contentType: "application/json", upsert: true });
  if (error) throw new Error(error.message);
  return next;
}
