"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiList } from "./client";
import type { AnnouncementRecord } from "./types";

const ANNOUNCEMENTS = ["announcements"] as const;

/** What was sent to the signed-in person, newest first (Management gets every one). */
export const announcementsQuery = { queryKey: ANNOUNCEMENTS, queryFn: async () => await apiList<AnnouncementRecord>("/api/announcements", "announcements") };
export function useAnnouncements() {
  return useQuery(announcementsQuery);
}

export interface AnnouncementInput {
  title: string; whatChanged: string; from: string; to: string; firstDate: string; contact: string;
  audience: { kind: AnnouncementRecord["Audience"]["kind"]; values: string[] };
}

export function useSendAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: AnnouncementInput) => (await apiFetch<{ announcement: AnnouncementRecord }>("/api/announcements", { method: "POST", body: input })).announcement,
    onSuccess: () => qc.invalidateQueries({ queryKey: ANNOUNCEMENTS }),
  });
}

export function useRemoveAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (announcementId: string) => apiFetch("/api/announcements", { method: "DELETE", body: { announcementId } }),
    onSuccess: (_r, id) => qc.setQueryData<AnnouncementRecord[]>(ANNOUNCEMENTS, (rows) => rows?.filter((a) => a.AnnouncementID !== id)),
  });
}

export function useMarkAnnouncementsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[] | "all") => apiFetch("/api/announcements", { method: "PATCH", body: { ids } }),
    onSuccess: (_r, ids) =>
      qc.setQueryData<AnnouncementRecord[]>(ANNOUNCEMENTS, (rows) => rows?.map((a) => (ids === "all" || ids.includes(a.AnnouncementID) ? { ...a, unread: false } : a))),
  });
}
