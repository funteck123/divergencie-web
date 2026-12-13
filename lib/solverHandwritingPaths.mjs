// TKT-0563: the rules for a saved handwriting path. No imports: the website and the PC service (scoresCore.mjs) both use it.
export const HANDWRITING_BUCKET = "solver-handwriting";

/** One part of a path: letters, digits, dot, dash and underscore only, never "." or "..". */
export const safePart = (value) => String(value ?? "").replace(/[^A-Za-z0-9._-]/g, "-").replace(/^\.+/, "-").slice(0, 200) || "-";

/** Is this a saved drawing that lies in this account's own folder? */
export function ownsHandwritingPath(accountId, path) {
  const parts = typeof path === "string" ? path.split("/") : [];
  return parts.length === 3 && parts[0] === safePart(accountId) && parts.every((p) => p && p === safePart(p)) && parts[2].endsWith(".png");
}
