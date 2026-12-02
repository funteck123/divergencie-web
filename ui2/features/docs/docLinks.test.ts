import { describe, expect, it } from "vitest";
import { canRead, loadDocs } from "@/lib/docs";
import { DOC_LINKS, docHref } from "./docLinks";

describe("docLinks", () => {
  const docs = loadDocs();
  it("every portal page points at a guide that exists", () => {
    for (const [page, slug] of Object.entries(DOC_LINKS)) expect(docs.some((d: { slug: string }) => d.slug === slug), `${page} -> ${slug}`).toBe(true);
  });
  it("the audience folder matches the portal page's role, so a Management page opens a Management guide", () => {
    for (const [page, slug] of Object.entries(DOC_LINKS)) {
      const role = page.split("/")[2];
      expect(slug.split("/")[0], page).toBe(role);
    }
  });
  it("a guide for a page is readable by the people who see that page", () => {
    for (const slug of Object.values(DOC_LINKS)) {
      const doc = docs.find((d: { slug: string }) => d.slug === slug)!;
      expect(canRead(doc, { userType: "Management" })).toBe(true);
    }
  });
  it("gives a link for a page with a guide and none for a page without", () => {
    expect(docHref("/v2/management/schedule")).toBe("/docs/management/schedule/offer-a-trial-or-interview-slot");
    expect(docHref("/v2/management/billing")).toBeNull();
  });
});
