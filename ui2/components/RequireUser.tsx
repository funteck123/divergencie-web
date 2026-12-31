"use client";

import { Skeleton } from "./Skeleton";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { syncPreferences } from "@/ui2/lib/preferencesSync";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchFor } from "@/ui2/queries/prefetch";
import { roleHomePath } from "@/lib/client";
import { newUiAvailableFor } from "@/lib/uiPreference";

export interface SessionUser {
  UserID: string;
  UserType: string;
  Name: string;
  UiPreference?: string;
}

const STORAGE_KEY = "dcp1_user"; // same key the classic client uses (lib/client.js)

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
const readStored = () => window.localStorage.getItem(STORAGE_KEY);
// undefined = still on the server or hydrating: nothing is known yet.
const readOnServer = () => undefined;

function parseUser(raw: string | null | undefined): SessionUser | null | undefined {
  if (raw === undefined) return undefined;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

/**
 * Same guard as the classic dashboards: the stored user decides, the API enforces the real permission.
 * Not signed in goes to /login; an account type the new UI does not cover yet goes to its classic home.
 */
export function RequireUser({ allow, children }: { allow?: readonly string[]; children: (user: SessionUser) => ReactNode }) {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, readStored, readOnServer);
  const user = useMemo(() => parseUser(raw), [raw]);
  const qc = useQueryClient();
  const allowed = !!user && newUiAvailableFor(user.UserType) && (!allow || allow.includes(user.UserType));

  useEffect(() => {
    if (user === undefined) return;
    if (!user) router.replace("/login");
    else if (!allowed) router.replace(roleHomePath(user.UserType));
  }, [user, allowed, router]);

  // TKT-0502: the Question Solver library (students) and the Management tables load behind the first page, so the next screen opens with no spinner.
  useEffect(() => { if (user && allowed) prefetchFor(qc, user); }, [user, allowed, qc]);

  // saved views belong to the account: they are fetched before the page is drawn, so it opens the way the person left it on any device
  const [ready, setReady] = useState("");
  const id = user && allowed ? user.UserID : "";
  useEffect(() => { if (id) void syncPreferences(id).then(() => { window.localStorage.setItem(`u2.synced:${id}`, "1"); setReady(id); }); }, [id]);
  // A browser that has had them once draws at once from its own copy; the account's copy still arrives behind the page.

  const hasCopy = !!id && window.localStorage.getItem(`u2.synced:${id}`) === "1";
  if (!user || !allowed || (ready !== user.UserID && !hasCopy)) return <Skeleton height="var(--u2-bar-height)" />;
  return <>{children(user)}</>;
}
