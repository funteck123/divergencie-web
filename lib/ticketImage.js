import sharp from "sharp";

// The pictures of a ticket (screenshots or photos the sender attached), each kept small: whatever arrives is decoded, turned upright, scaled down to at most
// 1280 px on its longest side and saved as a JPEG at quality 60 (a full screen is about 60 to 120 KB). It lives in the app's private storage bucket under a fixed
// name, tickets/<TicketID>.jpg (then <TicketID>-2.jpg and on), so the ticket record itself only carries a flag and nobody can open the file without a short-lived signed link.
const BUCKET = "payment-proofs"; // the existing private bucket (lib/storage.js); ticket pictures sit in its tickets/ folder
export const MAX_SIDE = 1280;
export const MAX_HEIGHT = 4000; // a picture with blank pages added below it is tall: it keeps its full width, so the writing stays readable
export const JPEG_QUALITY = 60;
export const MAX_INPUT_BYTES = 6 * 1024 * 1024;
export const ticketImagePath = (ticketId, n = 1) => `tickets/${ticketId}${n > 1 ? `-${n}` : ""}.jpg`;

/** Which of these file names are pictures of this ticket, in the order they were attached. */
export function ticketImageNames(ticketId, names) {
  const re = new RegExp(`^${ticketId}(?:-(\\d+))?\\.jpg$`);
  return names.map((name) => ({ name, m: re.exec(name) })).filter((x) => x.m).sort((a, b) => Number(a.m[1] || 1) - Number(b.m[1] || 1)).map((x) => x.name);
}

/**
 * "data:image/jpeg;base64,..." -> Buffer, or null. Only JPEG, PNG and WebP, the first bytes must match the type named, at most 6 MB.
 * (The picture is decoded again by compressImage, so a file that only pretends to be an image fails there.)
 */
export function parseImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length || buf.length > MAX_INPUT_BYTES) return null;
  const ok =
    (m[1] === "jpeg" && buf[0] === 0xff && buf[1] === 0xd8) ||
    (m[1] === "png" && buf[0] === 0x89 && buf[1] === 0x50) ||
    (m[1] === "webp" && buf.subarray(8, 12).toString() === "WEBP");
  return ok ? buf : null;
}

/** Decode, upright, scale down (never up), flatten transparency onto white, re-encode as a small JPEG. Metadata such as location in a photo is dropped. Throws if not an image. */
export async function compressImage(buf) {
  return sharp(buf)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_HEIGHT, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}

// The storage client is loaded only when a picture is saved or opened, so the pure functions above can be tested without database settings.
async function storage() {
  const { supabase } = await import("./db-supabase.js");
  return supabase.storage.from(BUCKET);
}

export async function saveTicketImage(ticketId, jpeg, n = 1) {
  const { error } = await (await storage()).upload(ticketImagePath(ticketId, n), jpeg, { contentType: "image/jpeg", upsert: true });
  return !error;
}

/** Links to every picture of the ticket, first one first. Empty when none can be opened. */
export async function ticketImageUrls(ticketId, seconds = 300) {
  const bucket = await storage();
  const { data: files, error } = await bucket.list("tickets", { search: ticketId });
  if (error) return [];
  const names = ticketImageNames(ticketId, (files || []).map((x) => x.name));
  if (!names.length) return [];
  const signed = await bucket.createSignedUrls(names.map((name) => `tickets/${name}`), seconds);
  return signed.error ? [] : signed.data.map((x) => x.signedUrl).filter(Boolean);
}
