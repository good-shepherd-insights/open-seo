import { safeHttpUrl } from "@/shared/safe-url";
import type { SerpResultItem } from "@/types/keywords";

/** A result's page, or its site when Google hid the page behind a redirect. */
export function serpRowLink({
  url,
  domain,
}: Pick<SerpResultItem, "url" | "domain">) {
  const page = safeHttpUrl(url);
  if (page) return { href: page, isSite: false };
  const site = domain ? safeHttpUrl(`https://${domain}/`) : null;
  return site ? { href: site, isSite: true } : null;
}
