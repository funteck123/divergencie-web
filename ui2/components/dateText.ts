/** dd/mm/yyyy text <-> "YYYY-MM-DD" (TKT-0516). Pure rules for DateInput. */

/** "2026-12-05" -> "05/12/2026". Anything that is not a real ISO date gives "". */
export function isoToText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m && isRealDate(+m[1]!, +m[2]!, +m[3]!) ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export function isRealDate(y: number, m: number, d: number): boolean {
  if (y < 1000 || m < 1 || m > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** "05/12/2026" -> "2026-12-05"; "" for anything incomplete or not a real calendar date (31/02/2026). */
export function textToIso(text: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  return m && isRealDate(+m[3]!, +m[2]!, +m[1]!) ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/** What the box shows after a key press: digits only, slashes put in after day and month. Deleting a slash removes the digit before it. */
export function typing(next: string, prev: string): string {
  let digits = next.replace(/\D/g, "").slice(0, 8);
  const fmt = (d: string) => (d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  let out = fmt(digits);
  if (next.length < prev.length && out === prev) { digits = digits.slice(0, -1); out = fmt(digits); }
  return out;
}

/** "" when the text is empty or a valid date inside min and max, else a short reason. */
export function dateProblem(text: string, min?: string, max?: string): string {
  if (!text) return "";
  const iso = textToIso(text);
  if (!iso) return text.length < 10 ? "Type the date as dd/mm/yyyy." : "That is not a real date.";
  if (min && iso < min) return `Not before ${isoToText(min)}.`;
  if (max && iso > max) return `Not after ${isoToText(max)}.`;
  return "";
}
