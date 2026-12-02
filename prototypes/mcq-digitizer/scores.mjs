// Score tracking for mcq-digitizer -- deliberately its own module, isolated
// from the main app's lib/db-supabase.js and lib/storage.js: this prototype
// stays independent of the main Next.js app (own Supabase client, own table,
// no shared code), so it can keep working even if the main app's DB layer
// changes shape. See planning/mcq-digitizer-integration-plan.md for why.
//
// No login in this prototype -- the account travels as ?account=<id> and
// (optionally) &name=<display name> on the link a student is given. If name
// is missing, callers should fall back to showing the raw account id rather
// than failing.
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { setScoresClient } from "./scoresCore.mjs";

// TKT-0455: the score functions live in scoresCore.mjs so the website can use them too. This file keeps what only the
// Question Solver service on the PC needs: loading .env.local and building the database client.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..", "..");
dotenv.config({ path: path.join(REPO_ROOT, ".env.local") });

let client = null;
function getClient() {
  if (client) return client;
  const url = process.env.V7_SUPABASE_URL;
  const key = process.env.V7_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}
setScoresClient(getClient);

export * from "./scoresCore.mjs";
