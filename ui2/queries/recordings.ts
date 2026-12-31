"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch, apiList } from "./client";

/** One class recording on YouTube (unlisted), already cut down by the server to what this person may see. */
export interface RecordingRecord {
  RecordingID: string;
  YouTubeId: string;
  Title: string;
  Level: string;
  Subject: string;
  SubjectCode: string;
  /** Set when the subject has several components, for example "Pure Mathematics 1" under 9709. */
  Component?: string;
  ChapterNo: number;
  ChapterName: string;
  Date: string;
  Batch: string;
  DurationMin: number;
  Hidden?: boolean;
}

export const recordingsQuery = { queryKey: ["recordings"] as const, queryFn: async () => await apiList<RecordingRecord>("/api/recordings", "recordings") };
export function useRecordings() {
  return useQuery(recordingsQuery);
}

type Watched = Record<string, string>;
const PROGRESS = ["recording-progress"] as const;

/** The signed-in person's watched recordings (kept on the server, so it follows them to another device). */
export function useWatched() {
  return useQuery({ queryKey: PROGRESS, retry: 1, queryFn: async () => (await apiFetch<{ watched: Watched }>("/api/recordings/progress")).watched ?? {} });
}

export function useSetWatched() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; watched: boolean }) => apiFetch<{ saved: boolean; reason?: string }>("/api/recordings/progress", { method: "POST", body: v }),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: PROGRESS });
      const before = client.getQueryData<Watched>(PROGRESS);
      const next = { ...(before ?? {}) };
      if (v.watched) next[v.id] = new Date().toISOString(); else delete next[v.id];
      client.setQueryData(PROGRESS, next);
      return { before };
    },
    onSuccess: (r) => { if (r.reason === "impersonating") toast.info("You are viewing as this person, so nothing was saved to their progress."); },
    onError: (e, _v, context) => { client.setQueryData(PROGRESS, context?.before); toast.error(`Could not save your progress: ${e instanceof Error ? e.message : "try again"}`); },
  });
}
