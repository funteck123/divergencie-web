"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { accountKey, restoreCache, saveCache } from "./persist";
import { makeQueryClient } from "./queryClient";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** One query cache per browser tab, created once. The last data of this account is put back before the first paint, and saved as it changes (TKT-0479). */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  useBeforePaint(() => {
    const key = accountKey(window.localStorage);
    if (key) restoreCache(client, window.sessionStorage, key);
    let timer: number | undefined;
    const save = () => {
      const now = accountKey(window.localStorage); // read each time: sign out and "view as" change who is signed in
      if (now) saveCache(client, window.sessionStorage, now);
    };
    const stop = client.getQueryCache().subscribe((e) => {
      if (e.type !== "updated" || e.action.type !== "success") return;
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 400);
    });
    window.addEventListener("pagehide", save);
    return () => { stop(); window.clearTimeout(timer); window.removeEventListener("pagehide", save); };
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
