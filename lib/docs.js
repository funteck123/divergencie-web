import fs from "node:fs";
import path from "node:path";

// TKT-0481 phase 1: the how-to pages at /docs. Pages are Markdown files in content/docs/<audience>/<area>/<topic>.md with a
// small front matter block. This file holds the rules (reading the files, who may read a page, the tree, the checks); it
// renders nothing. Management pages are never public: canRead() is the only gate and the page calls it on the server.
export const DOCS_ROOT = path.join(process.cwd(), "content", "docs");
export const AUDIENCES = ["management", "teacher", "staff", "student", "parent", "ambassador", "trial-and-interview", "common"];
export const AUDIENCE_LABEL = { management: "Management", teacher: "Teacher", staff: "Staff", student: "Student", parent: "Parent", ambassador: "Ambassador", "trial-and-interview": "Trial and interview", common: "Everyone" };
const SLUG_PART = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REQUIRED = ["title", "audience", "summary", "updated"];

/** Splits "---\nkey: value\n---\nbody". A value is a plain string; `related` is a comma list. Throws on a missing or broken block. */
export function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error("Missing front matter block.");
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const i = line.indexOf(":");
    if (i < 1) throw new Error(`Bad front matter line: ${line}`);
    data[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { data, body: m[2] };
}

export const slugParts = (slug) => String(slug).split("/");
export const validSlug = (slug) => slugParts(slug).length >= 2 && slugParts(slug).length <= 4 && slugParts(slug).every((p) => SLUG_PART.test(p));

/** Reads every .md file under the docs folder. Each doc: slug (path without extension), audience (first folder), area, topic and the front matter. */
export function loadDocs(root = DOCS_ROOT) {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".md")) {
        const slug = path.relative(root, p).replace(/\\/g, "/").replace(/\.md$/, "");
        const { data, body } = parseFrontMatter(fs.readFileSync(p, "utf8"));
        const parts = slugParts(slug);
        out.push({ slug, audience: parts[0], area: parts.length > 2 ? parts[1] : "", topic: parts[parts.length - 1], title: data.title ?? "", summary: data.summary ?? "", updated: data.updated ?? "", order: Number(data.order ?? 100), related: (data.related ?? "").split(",").map((s) => s.trim()).filter(Boolean), frontAudience: data.audience ?? "", body });
      }
    }
  };
  walk(root);
  return out.sort((a, b) => a.audience.localeCompare(b.audience) || a.area.localeCompare(b.area) || a.order - b.order || a.title.localeCompare(b.title));
}

/** Problems that would publish a broken page. An empty list means every page is sound. */
export function checkDocs(docs) {
  const problems = [];
  const slugs = new Set(docs.map((d) => d.slug));
  for (const d of docs) {
    const at = (msg) => problems.push(`${d.slug}: ${msg}`);
    if (!validSlug(d.slug)) at("the address must be lowercase words joined by hyphens, 2 to 4 parts");
    if (!AUDIENCES.includes(d.audience)) at(`unknown audience folder "${d.audience}"`);
    if (d.frontAudience !== d.audience) at(`front matter audience "${d.frontAudience}" does not match its folder`);
    for (const k of REQUIRED) if (!String({ title: d.title, audience: d.frontAudience, summary: d.summary, updated: d.updated }[k]).trim()) at(`missing ${k}`);
    if (d.updated && !/^\d{4}-\d{2}-\d{2}$/.test(d.updated)) at("updated must be a date like 2026-12-03");
    if (/—/.test(d.body + d.title + d.summary)) at("contains an em dash (project writing rule)");
    for (const r of d.related) if (!slugs.has(r)) at(`related page "${r}" does not exist`);
  }
  return problems;
}

/** Public pages are readable by anyone. Management pages only by a signed-in Management account. */
export const isPublic = (doc) => doc.audience !== "management";
export const canRead = (doc, session) => isPublic(doc) || session?.userType === "Management";

/** Finds a page by the address parts the browser sent. Anything that is not a clean slug finds nothing (no path tricks). */
export function findDoc(docs, parts) {
  if (!Array.isArray(parts) || !parts.every((p) => SLUG_PART.test(p))) return null;
  return docs.find((d) => d.slug === parts.join("/")) ?? null;
}

/** audience -> area -> pages, for the left tree, with only the pages this person may read. Empty audiences are left out. */
export function treeOf(docs, session) {
  const tree = [];
  for (const a of AUDIENCES) {
    const pages = docs.filter((d) => d.audience === a && canRead(d, session));
    if (!pages.length) continue;
    const areas = [...new Set(pages.map((p) => p.area))];
    tree.push({ audience: a, label: AUDIENCE_LABEL[a], areas: areas.map((area) => ({ area, pages: pages.filter((p) => p.area === area) })) });
  }
  return tree;
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** The page's "## " headings with stable anchors (the same function builds the ids in the page). */
export function outline(body) {
  return [...body.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => ({ text: m[1], id: slugify(m[1]) }));
}
export { slugify };
