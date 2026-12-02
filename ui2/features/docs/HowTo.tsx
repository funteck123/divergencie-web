import { LinkButton } from "@/ui2/components/Button";
import { docHref } from "./docLinks";

/** The "How to" link in a page's title bar. Label only. It shows nothing when the page has no guide. */
export function HowTo({ path }: { path: string }) {
  const href = docHref(path);
  return href ? <LinkButton href={href}>How to</LinkButton> : null;
}
