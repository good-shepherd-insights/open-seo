import { dataforseoPricing } from "@/server/lib/dataforseo/pricing";
import { SERP_ANALYSIS_DEPTH } from "@/server/lib/dataforseo/serp";
import { creditsForProviderUsd } from "@/shared/billing";
import { DEFAULT_BACKLINKS_PAGE_SIZE } from "@/types/schemas/backlinks";

// The "~N credits" quotes in tool descriptions, from the same estimators and
// markup the metering seam charges with, so a price or markup change moves
// the quotes too. The keyword and market only fill the estimators' inputs.
const query = { keyword: "seo", locationCode: 2840, languageCode: "en" };

/** One research_keywords source call (suggestions, ideas or related). */
function labsResearchCredits(limit: number) {
  return creditsForProviderUsd(
    dataforseoPricing.keywords.ideas({ ...query, limit }),
  );
}

/** One get_serp_results keyword at a depth, on the high-priority queue. */
function serpCredits(depth: number) {
  return creditsForProviderUsd(
    dataforseoPricing.serp.taskPost({ ...query, depth }),
  );
}

const serpDefault = serpCredits(SERP_ANALYSIS_DEPTH);

// get_backlinks_overview: a summary and the top 100 referring domains, plus a
// year of daily history for a domain (history has no page form).
const backlinksTarget = { target: "example.com" };
const backlinksPageCredits =
  creditsForProviderUsd(dataforseoPricing.backlinks.summary(backlinksTarget)) +
  creditsForProviderUsd(
    dataforseoPricing.backlinks.referringDomains({
      ...backlinksTarget,
      limit: 100,
    }),
  );
// Any one-year span: buildBacklinksDateRange ends yesterday, a year back.
const backlinksHistoryCredits = creditsForProviderUsd(
  dataforseoPricing.backlinks.history({
    ...backlinksTarget,
    dateFrom: "2025-12-10",
    dateTo: "2026-12-10",
  }),
);

// The Labs market for get_domain_overview and get_domain_keyword_suggestions.
const domainQuery = {
  target: "example.com",
  locationCode: query.locationCode,
  languageCode: query.languageCode,
};

export const DATAFORSEO_QUOTES = {
  // Auto mode blends suggestions and ideas at half the result limit each.
  researchSeedDefault: 2 * labsResearchCredits(75),
  researchSeed500: 2 * labsResearchCredits(250),
  // An obscure seed's fallback: one related call at the full result limit.
  researchFallbackMin: labsResearchCredits(150),
  researchFallbackMax: labsResearchCredits(500),
  researchGoogleAds: creditsForProviderUsd(
    dataforseoPricing.keywords.adsIdeas({ ...query, limit: 150 }),
  ),
  serpDefault,
  // Averaged over depths 20-100, since each call's credits are ceiled.
  serpPer10: ((serpCredits(100) - serpDefault) / 9).toFixed(1),
  backlinksOverviewDomain: backlinksPageCredits + backlinksHistoryCredits,
  backlinksOverviewPage: backlinksPageCredits,
  domainOverview: creditsForProviderUsd(
    dataforseoPricing.domain.rankOverview(domainQuery),
  ),
  // DomainService.getSuggestedKeywords reads the top 100 ranked keywords.
  domainKeywordSuggestions: creditsForProviderUsd(
    dataforseoPricing.domain.rankedKeywords({ ...domainQuery, limit: 100 }),
  ),
  backlinksRowsPage: creditsForProviderUsd(
    dataforseoPricing.backlinks.rows({
      target: "example.com",
      limit: DEFAULT_BACKLINKS_PAGE_SIZE,
    }),
  ),
} as const;
