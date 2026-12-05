"use client";

import { docsFor } from "./docs";
import "./documentation.css";

/** Owner request 5 Dec 2026: the documentation page body. Shows the sections `docsFor` allows for the signed-in role. */
export function DocumentationView({ role }: { role: string }) {
  const sections = docsFor(role);
  if (sections.length === 0) return <p className="u2-muted">No documentation for your role yet.</p>;
  return (
    <div className="u2-docs">
      {sections.map((s) => (
        <section key={s.role} aria-label={`${s.role} documentation`}>
          <h2>{s.role}</h2>
          {s.entries.map((e) => (
            <article key={`${e.page}-${e.title}`}>
              <h3>{e.title} <span className="u2-muted">· {e.page}</span></h3>
              <p>{e.text}</p>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
