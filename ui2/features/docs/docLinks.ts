/** Which how-to guide opens from which portal page (TKT-0481). One place, so a page cannot link to a guide that does not exist: docLinks.test.ts checks every entry. */
export const DOC_LINKS: Record<string, string> = {
  "/v2/management/schedule": "management/schedule/offer-a-trial-or-interview-slot",
};
export const docHref = (portalPath: string) => (DOC_LINKS[portalPath] ? `/docs/${DOC_LINKS[portalPath]}` : null);
