// The catalogue of every class recording (what was recorded, processed, uploaded), for the Management Recordings tab. The catalogue is built on the owner's machine,
// so a copy is put in private Supabase Storage by scripts/ops/recording_dataset_publish.py. It never goes into the public code repository.
import { createClient } from "@supabase/supabase-js";

const BUCKET = "recording-progress"; // the same private bucket as watch progress
const PATH = "_catalogue/dataset.json";
let sb;
const client = () => (sb ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));

const TEXT = ["key", "title", "curriculum", "subject", "code", "component", "chapterNo", "chapter", "date", "batch", "instructor", "category", "youtubeId", "hold"];
const FLAGS = ["duplicate", "processed", "ready"];

/** Only the known fields, with their types. A row without a key is dropped. */
export function cleanRow(r) {
  const out = {};
  for (const k of TEXT) out[k] = String(r?.[k] ?? "").trim().slice(0, 200);
  for (const k of FLAGS) out[k] = r?.[k] === true;
  return out.key ? out : null;
}

export async function readDataset() {
  const { data, error } = await client().storage.from(BUCKET).download(PATH);
  if (error || !data) return null;
  try { return JSON.parse(await data.text()); } catch { return null; }
}

export async function writeDataset(rows, at = new Date().toISOString()) {
  const c = client();
  const bucket = await c.storage.getBucket(BUCKET);
  if (!bucket.data) await c.storage.createBucket(BUCKET, { public: false });
  const { error } = await c.storage.from(BUCKET).upload(PATH, Buffer.from(JSON.stringify({ updated: at, rows })), { contentType: "application/json", upsert: true });
  if (error) throw new Error(`Could not save the recording catalogue: ${error.message}`);
}
