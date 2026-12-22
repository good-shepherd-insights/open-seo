/**
 * Finding rules for cards that had none. Same contract as samFindings.ts:
 * pure, free, from the data the card already holds; a finding, a quiet line,
 * or null (the tray collapses to the mark and Ask about this). Every line
 * these cards show is written here. Kept apart from samFindings.ts for its
 * size; it imports from there, so samFindings.ts must not import it back
 * (import/no-cycle).
 */
import { formatNumber } from "@/client/features/keywords/utils";
import { samCardQuestions } from "@/client/features/sam/samCardQuestions";
import {
  plural,
  samFindings,
  strong,
  sum,
  type SamFindingResult,
} from "@/client/features/sam/samFindings";

// One keyword is chance; two or more is a pattern (samFindings' minPattern).
const MIN_PATTERN = 2;

const finding = (
  card: string,
  parts: Extract<SamFindingResult, { kind: "finding" }>["parts"],
): SamFindingResult => ({
  kind: "finding",
  parts,
  questions: samCardQuestions(card).slice(0, 3),
});
const quiet = (text: string): SamFindingResult => ({ kind: "quiet", text });

/** The last Keyword research run's top keywords: the easy ones with volume. */
function keywordResearch(
  rows: { keywordDifficulty: number | null; searchVolume: number | null }[],
): SamFindingResult | null {
  if (!rows.some((row) => row.keywordDifficulty != null)) return null;
  const { easyDifficulty } = samFindings;
  const easy = rows.filter(
    (row) =>
      row.keywordDifficulty != null &&
      row.keywordDifficulty <= easyDifficulty &&
      (row.searchVolume ?? 0) > 0,
  );
  if (rows.length === 1)
    return quiet(
      `The top keyword ${easy.length ? "is" : "isn’t"} easy to rank for.`,
    );
  const top = `top ${formatNumber(rows.length)} keywords`;
  if (easy.length < MIN_PATTERN)
    return quiet(
      `${easy.length === 0 ? "None" : "One"} of the ${top} is easy to rank for.`,
    );
  return finding("Keyword research", [
    strong(`${formatNumber(easy.length)} of the ${top}`),
    ` are easy to rank for (difficulty ${easyDifficulty} or under). Together they get `,
    strong(
      `${formatNumber(sum(easy.map((row) => row.searchVolume)))} searches a month`,
    ),
    ".",
  ]);
}

/**
 * Each site's latest Domain overview: the competitors with more estimated
 * organic traffic. Only sites with a figure count, on both sides.
 */
function competitors(
  sites: { isProject: boolean; organicTraffic: number | null }[],
): SamFindingResult | null {
  const own = sites.find((site) => site.isProject)?.organicTraffic;
  const rivals = sites.filter(
    (site) => !site.isProject && site.organicTraffic != null,
  );
  if (own == null || rivals.length === 0) return null;
  const ahead = rivals.filter((site) => site.organicTraffic! > own).length;
  const metric = "estimated organic traffic than you";
  if (rivals.length === 1)
    return ahead
      ? finding("Competitors", [
          strong("Your competitor"),
          ` gets more ${metric}.`,
        ])
      : quiet(
          `Nothing needs you here. Your competitor doesn’t get more ${metric}.`,
        );
  const of = `your ${formatNumber(rivals.length)} competitors`;
  if (ahead === 0)
    return quiet(`Nothing needs you here. None of ${of} gets more ${metric}.`);
  return finding("Competitors", [
    strong(`${formatNumber(ahead)} of ${of}`),
    ` ${ahead === 1 ? "gets" : "get"} more ${metric}.`,
  ]);
}

/**
 * Your tracked keywords next to the competitors tracking them
 * (CompetitorsService.getComparison). A position is null when the site is
 * not in its checked results (the top `depth`), and absent when the site
 * doesn't track the keyword. A competitor is above you only when the saved
 * positions prove it: both ranked and theirs higher, or you not in your top
 * `depth` and them inside it.
 */
function rankingsAbove(
  rows: { positions: Record<string, number | null> }[],
  own: string,
  ownDepth: number,
): SamFindingResult | null {
  // Keywords at least one competitor was checked for: the rest compare nothing.
  const compared = rows.filter((row) =>
    Object.keys(row.positions).some((domain) => domain !== own),
  );
  if (compared.length === 0) return null;
  const above = compared.filter((row) => {
    const mine = row.positions[own];
    return Object.entries(row.positions).some(
      ([domain, theirs]) =>
        domain !== own &&
        theirs != null &&
        (mine != null ? theirs < mine : theirs <= ownDepth),
    );
  }).length;
  const of =
    compared.length === 1
      ? "the tracked keyword a competitor also tracks"
      : `the ${formatNumber(compared.length)} tracked keywords competitors also track`;
  if (above === 0)
    return quiet(
      `Nothing needs you here. No competitor ranks above you on ${of}.`,
    );
  return finding("Rankings on your tracked keywords", [
    "A competitor ranks above you on ",
    strong(compared.length === 1 ? of : `${formatNumber(above)} of ${of}`),
    ".",
  ]);
}

/**
 * Organic sessions in the card's period against the equal-length period
 * before it (Ga4OrganicOverviewService's previousPeriod).
 */
function ga4Sessions(
  current: number | null,
  previous: number | null,
): SamFindingResult | null {
  if (current == null || !previous) return null;
  if (current === previous)
    return quiet(
      "Nothing needs you here. Organic sessions are level with the period before.",
    );
  const percent = Math.abs(((current - previous) / previous) * 100);
  const change =
    percent < 1 ? "less than 1%" : `${formatNumber(Math.round(percent))}%`;
  if (current > previous)
    return quiet(
      `Nothing needs you here. Organic sessions are up ${change} on the period before.`,
    );
  return finding("Google Analytics", [
    "Organic sessions are ",
    strong(`down ${change}`),
    ": ",
    strong(plural(current, "session")),
    `, against ${formatNumber(previous)} in the period before.`,
  ]);
}

/** Rules for cards samFindings.ts has none for; import from here. */
export const samCardFindings = {
  keywordResearch,
  competitors,
  rankingsAbove,
  ga4Sessions,
};
