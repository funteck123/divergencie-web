import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { WB_ASSET_TYPES, decideSave, indexEntry, removeFromIndex, storagePaths, upsertIndex } from "./wbRules.js";

// 25 Nov 2026 (TKT-0443): DC Whiteboard boards live in a private Supabase Storage bucket, one folder per signed-in user: boards, a small index for the list,
// assets (pictures, video, audio, PDF) named by their checksum, and a trash folder for deleted boards and for the bigger copy when a board is shrunk on purpose.
// No database table is needed. Same storage account as the payment proofs (lib/storage.js).

const BUCKET = "whiteboards";
let sb;
/** 6 Dec 2026: the storage CDN can hold on to a file it served once, so a changed or deleted file (a share record: a revoked link, a new role) was still read as the old one for minutes. Every download carries a one-off query value, so it is read from the origin, never from a cache. */
const storageFetch = (url, opts = {}) => {
  const u = String(url);
  const get = !opts.method || opts.method === "GET";
  const next = get && u.includes("/storage/v1/object/") ? `${u}${u.includes("?") ? "&" : "?"}cb=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` : url;
  return fetch(next, { ...opts, cache: "no-store" });
};
const client = () => (sb ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false }, global: { fetch: storageFetch } }));
let ready;
const ensureBucket = () => (ready ??= (async () => {
  const c = client();
  const { data } = await c.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await c.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists|duplicate/i.test(error.message)) { ready = undefined; throw new Error(`Could not prepare the whiteboard storage: ${error.message}`); }
})());

const stamp = () => new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 15);

async function readJson(path) {
  await ensureBucket();
  const { data, error } = await client().storage.from(BUCKET).download(path);
  if (error || !data) return null;
  try { return JSON.parse(await data.text()); } catch { return null; }
}
async function writeJson(path, value) {
  await ensureBucket();
  const { error } = await client().storage.from(BUCKET).upload(path, Buffer.from(JSON.stringify(value)), { contentType: "application/json", upsert: true, cacheControl: "0" }); // 4 Dec 2026: no CDN copy, so a list or board that was just saved is the one read next (the notes list showed 13 of 14 for a while)
  if (error) throw new Error(`Could not save: ${error.message}`);
}

// TKT-0533: small key-value helpers for share records (token lookup and the owner's own pointer). Only the share code uses them.
export const readJsonAt = (path) => readJson(path);
export const writeJsonAt = (path, value) => writeJson(path, value);
export async function removeAt(path) { await ensureBucket(); await client().storage.from(BUCKET).remove([path]); }

export async function listBoards(userId, sessionId) {
  const list = (await readJson(storagePaths(userId).index)) ?? [];
  return sessionId ? list.filter((e) => e.sessionId === sessionId) : list;
}

export const getBoard = (userId, id) => readJson(storagePaths(userId).board(id));

/** Returns { status: 200 } when stored, { status: 409 } when a much smaller copy was refused (it is kept aside, the stored board is untouched). */
export async function saveBoard(userId, id, board, { force = false, sessionId } = {}) {
  const p = storagePaths(userId);
  const old = await readJson(p.board(id));
  const verdict = decideSave(old, board, force);
  if (verdict === "refuse") { await writeJson(p.backup("refused", id, stamp()), board); return { status: 409 }; }
  if (verdict === "shrunk") await writeJson(p.backup("shrunk", id, stamp()), old);
  await writeJson(p.board(id), board);
  const index = (await readJson(p.index)) ?? [];
  const keep = sessionId ?? index.find((e) => e.id === id)?.sessionId;   // a board keeps its session link when later saves do not name one
  await writeJson(p.index, upsertIndex(index, indexEntry(board, keep)));
  return { status: 200 };
}

export async function deleteBoard(userId, id) {
  const p = storagePaths(userId);
  const old = await readJson(p.board(id));
  if (old) {
    await writeJson(p.trash(id, stamp()), old);
    await client().storage.from(BUCKET).remove([p.board(id)]);
  }
  await writeJson(p.index, removeFromIndex((await readJson(p.index)) ?? [], id));
}

export async function putAsset(userId, ext, bytes) {
  if (!WB_ASSET_TYPES[ext]) throw new Error("type not allowed");
  await ensureBucket();
  const id = `${crypto.createHash("sha256").update(bytes).digest("hex")}.${ext}`;
  const { error } = await client().storage.from(BUCKET).upload(storagePaths(userId).asset(id), bytes, { contentType: WB_ASSET_TYPES[ext], upsert: true });
  if (error) throw new Error(`Could not store the file: ${error.message}`);
  return id;
}

export async function getAsset(userId, id) {
  await ensureBucket();
  const { data, error } = await client().storage.from(BUCKET).download(storagePaths(userId).asset(id));
  if (error || !data) return null;
  return { bytes: Buffer.from(await data.arrayBuffer()), type: WB_ASSET_TYPES[id.split(".").pop()] };
}

/** Test cleanup only: removes everything stored for one user id. */
export async function wipeUserForTests(userId) {
  await ensureBucket();
  const walk = async (dir) => {
    const { data } = await client().storage.from(BUCKET).list(dir, { limit: 1000 });
    const files = [];
    for (const f of data ?? []) { if (f.id) files.push(`${dir}/${f.name}`); else files.push(...(await walk(`${dir}/${f.name}`))); }
    return files;
  };
  const all = await walk(`u/${userId}`);
  if (all.length) await client().storage.from(BUCKET).remove(all);
  return all.length;
}

// TKT-0449 (DC Notes): notes the centre shares with students live in the same bucket under a user id that no account can have ("dcnotes"). The note is a board
// (one picture per page), so it opens in the DC Whiteboard as it is. notes.json is the list shown in the Question Solver.
export const NOTES_USER = "dcnotes";
export const readNotesIndex = async () => (await readJson(`u/${NOTES_USER}/notes.json`)) ?? [];
export const writeNotesIndex = (list) => writeJson(`u/${NOTES_USER}/notes.json`, list);
