import { getImpersonatorInfo } from "@/lib/client";

// A person's saved view choices follow their account (see app/api/preferences). This browser keeps a copy in localStorage so pages read them at once;
// the account's copy wins when a page opens, and a choice made here is sent up at once. Nothing here may break a page: every failure is swallowed.
const KEYS = ["u2-default-view:", "u2.groupDefault:", "u2-quiz-layout"];
const isKey = (k: string) => KEYS.some((p) => k.startsWith(p));
const viewingAsSomeone = () => { try { return !!getImpersonatorInfo(); } catch { return false; } };

function send(changes: Record<string, string | null>) {
  if (typeof window === "undefined" || typeof fetch === "undefined" || viewingAsSomeone()) return Promise.resolve();
  return fetch("/api/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes }), keepalive: true }).then(() => undefined, () => undefined);
}

/** Called when a choice is made or removed (an empty value removes it). */
export function pushPreference(key: string, value: string) {
  if (isKey(key)) void send({ [key]: value || null });
}

const synced = new Map<string, Promise<void>>();
/** Once per page load: copy the account's choices into this browser, and send up the ones only this browser has (a first sync from an old device). Never rejects. */
export function syncPreferences(userId: string): Promise<void> {
  if (typeof window === "undefined" || viewingAsSomeone()) return Promise.resolve();
  const have = synced.get(userId);
  if (have) return have;
  const run = (async () => {
    try {
      const res = await Promise.race([fetch("/api/preferences"), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 4000))]);
      if (!res.ok) return;
      const server = ((await res.json()) as { prefs?: Record<string, string> }).prefs ?? {};
      for (const [k, v] of Object.entries(server)) if (isKey(k) && typeof v === "string") window.localStorage.setItem(k, v);
      const onlyHere: Record<string, string> = {};
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i) ?? "";
        const v = window.localStorage.getItem(k);
        if (isKey(k) && v && !(k in server)) onlyHere[k] = v;
      }
      if (Object.keys(onlyHere).length) await send(onlyHere);
    } catch { /* offline or slow: the page opens with what this browser has */ }
  })();
  synced.set(userId, run);
  return run;
}
