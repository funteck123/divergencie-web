// TKT-0467: which recordings a person has watched, kept across their devices. One small file per account in private Supabase Storage (the same account as the
// whiteboard boards), so no database table or migration is needed.
import { createClient } from "@supabase/supabase-js";

const BUCKET = "recording-progress";
let sb;
const client = () => (sb ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));
let ready;
const ensureBucket = () => (ready ??= (async () => {
  const c = client();
  const { data } = await c.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await c.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists|duplicate/i.test(error.message)) { ready = undefined; throw new Error(`Could not prepare the progress storage: ${error.message}`); }
})());

const pathOf = (userId) => `${encodeURIComponent(userId)}.json`;

/** { videoId: ISO time watched }. A person with nothing yet has {}. A storage fault throws, so it is never mistaken for "nothing watched" and written over. */
export async function readProgress(userId) {
  await ensureBucket();
  const { data, error } = await client().storage.from(BUCKET).download(pathOf(userId));
  if (error) {
    if (/not found|does not exist|object not found/i.test(error.message) || error.statusCode === "404" || error.status === 404) return {};
    const { data: list, error: listError } = await client().storage.from(BUCKET).list("", { search: pathOf(userId) });
    if (!listError && !list.some((f) => f.name === pathOf(userId))) return {};
    throw new Error(`Could not read progress: ${error.message}`);
  }
  try { const v = JSON.parse(await data.text()); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

export async function setWatched(userId, videoId, watched, at = new Date().toISOString()) {
  const all = await readProgress(userId);
  if (watched) all[videoId] = all[videoId] || at;
  else delete all[videoId];
  const { error } = await client().storage.from(BUCKET).upload(pathOf(userId), Buffer.from(JSON.stringify(all)), { contentType: "application/json", upsert: true });
  if (error) throw new Error(`Could not save progress: ${error.message}`);
  return all;
}
