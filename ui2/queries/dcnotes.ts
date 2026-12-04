"use client";

import { useQuery } from "@tanstack/react-query";
import { apiList } from "./client";

export interface DcNote { id: string; title: string; subject: string; chapter?: string; kind?: string; chapterNo?: number | null; pages: number; updated: number }

/** TKT-0449: the notes DivergenCIE shares, for the DC Notes list in the Question Solver. A fault shows no list rather than an error: the solver must work without it. */
export function useDcNotes() {
  return useQuery({ queryKey: ["dcnotes"] as const, queryFn: async () => await apiList<DcNote>("/api/dcnotes", "notes"), staleTime: 5 * 60_000, retry: false });
}
