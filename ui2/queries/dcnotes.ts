"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface DcNote { id: string; title: string; subject: string; chapter?: string; kind?: string; chapterNo?: number | null; scope?: string; pages: number; updated: number }
/** One syllabus chapter of a subject the viewer may see (TKT-0449). */
export interface DcChapter { scope: string; subject: string; chapter: string; title: string }
export interface DcNotesReply { notes: DcNote[]; chapters: DcChapter[] }

/** TKT-0449: the notes DivergenCIE shares and the syllabus chapters around them. A fault shows a plain message, never a crash. */
export const dcNotesQuery = {
    queryKey: ["dcnotes"] as const,
    queryFn: async (): Promise<DcNotesReply> => {
      const r = await apiFetch<Partial<DcNotesReply> | null>("/api/dcnotes");
      if (!Array.isArray(r?.notes)) throw new Error('The server reply is missing the "notes" list.');
      return { notes: r.notes, chapters: Array.isArray(r.chapters) ? r.chapters : [] }; // an older server sends no chapters: the page lists the notes alone
    },
    staleTime: 5 * 60_000,
    retry: false,
  };
export function useDcNotes() {
  return useQuery(dcNotesQuery);
}
