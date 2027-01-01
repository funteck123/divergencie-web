import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Marked } from "marked";
import { AUDIENCE_LABEL, canRead, findDoc, loadDocs, outline, slugify, treeOf } from "@/lib/docs";
import { getSession } from "@/lib/session";
import { DocsSearch } from "../DocsSearch";

// TKT-0481 phase 1. A page is read on the server: a Management guide is rendered only for a signed-in Management account, so its
// text is never in a public file or bundle. Raw HTML inside a guide is shown as text, never run.
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const md = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => esc(text),
    heading({ tokens, depth, text }) {
      const inner = this.parser.parseInline(tokens);
      return depth === 2 ? `<h2 id="${slugify(text)}">${inner}</h2>\n` : `<h${depth}>${inner}</h${depth}>\n`;
    },
  },
});

async function who() {
  return getSession({ cookies: await cookies(), headers: await headers() });
}

type Props = { params: Promise<{ slug?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = slug ? findDoc(loadDocs(), slug) : null;
  if (!doc) return { title: "How-to guides", robots: { index: true, follow: true } };
  return { title: doc.title, description: doc.summary, alternates: { canonical: `/docs/${doc.slug}` }, robots: doc.audience === "management" ? { index: false, follow: false } : { index: true, follow: true } };
}

export default async function DocsPage({ params }: Props) {
  const { slug } = await params;
  const docs = loadDocs();
  const session = await who();
  const doc = slug ? findDoc(docs, slug) : null;
  if (slug && !doc) notFound();
  if (doc && !canRead(doc, session)) {
    if (!session) redirect("/login"); // signed out: the sign-in page, not the text
    notFound(); // signed in but not Management: the page does not exist for this person
  }
  const tree = treeOf(docs, session);
  const readable = docs.filter((d) => canRead(d, session));
  const entries = readable.map((d) => ({ slug: d.slug, title: d.title, summary: d.summary, audience: AUDIENCE_LABEL[d.audience as keyof typeof AUDIENCE_LABEL] ?? d.audience }));
  const related = doc ? readable.filter((d) => doc.related.includes(d.slug)) : [];
  const idx = doc ? readable.filter((d) => d.audience === doc.audience) : [];
  const at = doc ? idx.findIndex((d) => d.slug === doc.slug) : -1;
  return (
    <>
      <header className="u2-docs__bar"><Link href="/docs">How-to guides</Link><Link href={session ? "/home" : "/login"}>{session ? "Back to the portal" : "Sign in"}</Link></header>
      <div className="u2-docs__shell">
        <nav className="u2-docs__tree" aria-label="Guides">
          <details open={!doc}>
            <summary>All guides</summary>
            {tree.map((t) => (
              <section key={t.audience}>
                <h2>{t.label}</h2>
                {t.areas.map((a) => (
                  <div key={a.area}>
                    {a.area && <h3>{a.area.replace(/-/g, " ")}</h3>}
                    <ul>{a.pages.map((p) => <li key={p.slug}><Link href={`/docs/${p.slug}`} aria-current={doc?.slug === p.slug ? "page" : undefined}>{p.title}</Link></li>)}</ul>
                  </div>
                ))}
              </section>
            ))}
          </details>
        </nav>
        <main className="u2-docs__main">
          {doc ? (
            <article>
              <h1>{doc.title}</h1>
              <p className="u2-docs__meta">{AUDIENCE_LABEL[doc.audience as keyof typeof AUDIENCE_LABEL]} guide. Updated {doc.updated}.</p>
              <div className="u2-docs__body" dangerouslySetInnerHTML={{ __html: md.parse(doc.body, { async: false }) as string }} />
              {related.length > 0 && <section className="u2-docs__related"><h2>Related guides</h2><ul>{related.map((r) => <li key={r.slug}><Link href={`/docs/${r.slug}`}>{r.title}</Link></li>)}</ul></section>}
              <p className="u2-docs__meta">
                {at > 0 && <Link href={`/docs/${idx[at - 1].slug}`}>Previous: {idx[at - 1].title}</Link>}
                {at > 0 && at < idx.length - 1 && " | "}
                {at >= 0 && at < idx.length - 1 && <Link href={`/docs/${idx[at + 1].slug}`}>Next: {idx[at + 1].title}</Link>}
              </p>
            </article>
          ) : (
            <>
              <h1>How-to guides</h1>
              <p className="u2-docs__meta">Step by step guides for the DivergenCIE portal.</p>
              <DocsSearch entries={entries} />
              {readable.length === 0 && <p className="u2-muted">No guides yet.</p>}
            </>
          )}
        </main>
        {doc && <aside className="u2-docs__outline" aria-label="On this page"><ul>{outline(doc.body).map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ul></aside>}
      </div>
    </>
  );
}
