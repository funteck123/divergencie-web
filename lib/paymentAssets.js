// TKT-0475: the UPI QR picture is kept in private Supabase Storage (never in the public repository) and handed only to signed-in people.
import { createClient } from "@supabase/supabase-js";

export const PAYMENT_BUCKET = "payment-assets";
export const UPI_QR_FILE = "upi-qr.png";
let sb;
const client = () => (sb ??= createClient(process.env.V7_SUPABASE_URL, process.env.V7_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));

/** The QR picture bytes, or null when none has been uploaded. A storage fault throws. */
export async function readUpiQr() {
  const { data, error } = await client().storage.from(PAYMENT_BUCKET).download(UPI_QR_FILE);
  if (error) {
    if (/not found|does not exist|object not found|bucket not found/i.test(error.message) || error.statusCode === "404" || error.status === 404) return null;
    throw new Error(`Could not read the payment QR: ${error.message}`);
  }
  return Buffer.from(await data.arrayBuffer());
}
