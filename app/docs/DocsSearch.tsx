"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, TextInput } from "@/ui2/components/Field";

export interface SearchEntry { slug: string; title: string; summary: string; audience: string }

/** Filters the pages this person may read by title and summary. It runs in the browser; nothing is sent anywhere. */
export function DocsSearch({ entries }: { entries: SearchEntry[] }) {
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? entries.filter((e) => words.every((w) => `${e.title} ${e.summary} ${e.audience}`.toLowerCase().includes(w))) : [];
  return (
    <div className="u2-docs__search" role="search">
      <Field label="Search the how-to guides">
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="offer a slot" />
      </Field>
      {words.length > 0 && hits.length === 0 && <p className="u2-muted">No guide matches. Try fewer words.</p>}
      {hits.length > 0 && (
        <ul className="u2-docs__results" aria-label="Search results">
          {hits.map((h) => (
            <li key={h.slug}><Link href={`/docs/${h.slug}`}>{h.title}</Link><p>{h.summary}</p></li>
          ))}
        </ul>
      )}
    </div>
  );
}
