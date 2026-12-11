import { DEFAULT_BACKLINKS_SPAM_THRESHOLD } from "@/types/schemas/backlinks";

/** Google Search Console's Disavow Links tool, where the file is uploaded. */
export const DISAVOW_LINKS_TOOL_URL =
  "https://search.google.com/search-console/disavow-links";

export const DISAVOW_CHECK_NOTE =
  "Check that these links are really bad before disavowing them. Google says most sites don't need to disavow anything, and disavowing good links can hurt rankings. A spam score is a heuristic, not a verdict.";

/**
 * The referring domains whose spam score is at or above the backlinks spam
 * threshold, lowercased, deduplicated and sorted. Unknown scores are left out.
 */
export function collectSpamDomains(
  rows: ReadonlyArray<{
    domain: string | null | undefined;
    spamScore: number | null | undefined;
  }>,
): string[] {
  const domains = new Set<string>();
  for (const row of rows) {
    const domain = row.domain?.trim().toLowerCase().replace(/\.$/, "");
    if (
      domain &&
      row.spamScore != null &&
      row.spamScore >= DEFAULT_BACKLINKS_SPAM_THRESHOLD
    ) {
      domains.add(domain);
    }
  }
  return [...domains].sort();
}

/**
 * Google's disavow file format: optional `#` comment lines, then one
 * `domain:example.com` line per domain.
 */
export function buildDisavowFile(
  domains: readonly string[],
  comments: readonly string[] = [],
): string {
  const lines = [
    ...comments.map((comment) => `# ${comment.replace(/[\r\n]+/g, " ")}`),
    ...domains.map((domain) => `domain:${domain}`),
  ];
  return `${lines.join("\n")}\n`;
}
