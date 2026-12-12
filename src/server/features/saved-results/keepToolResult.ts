import { withTenant } from "@/db";
import { SavedResultRepository } from "@/server/features/saved-results/SavedResultRepository";
import { buildCacheKey } from "@/server/lib/r2-cache";

// Agent tools (MCP, SAM, Every App) that pull provider data. Their results go
// into the same dated history as the app's own fetches (savedResult.ts).
const KEPT_TOOLS = new Set([
  "find_serp_competitors",
  "get_backlinks_overview",
  "get_backlinks_profile",
  "get_business_profile",
  "get_business_reviews",
  "get_business_updates",
  "get_dashboard_new_keywords",
  "get_domain_keyword_suggestions",
  "get_domain_overview",
  "get_google_analytics_audience_breakdown",
  "get_google_analytics_ecommerce_performance",
  "get_google_analytics_key_events",
  "get_google_analytics_measurement_health",
  "get_google_analytics_organic_landing_pages",
  "get_google_analytics_organic_overview",
  "get_google_analytics_page_performance",
  "get_google_analytics_site_search",
  "get_google_analytics_traffic_acquisition",
  "get_google_business_questions",
  "get_keyword_metrics",
  "get_local_serp_results",
  "get_ranked_keywords",
  "get_search_console_performance",
  "get_search_opportunities",
  "get_serp_results",
  "get_suggested_keywords",
  "explore_prompt",
  "inspect_urls",
  "lookup_brand",
  "research_ai_visibility_prompts",
  "research_keywords",
  "search_local_businesses",
]);

const TARGET_ARGS = [
  "domain",
  "target",
  "keyword",
  "query",
  "url",
  "prompt",
  "seed",
  "cid",
  "placeId",
] as const;

/**
 * Keeps a successful agent tool result as a dated saved result of its
 * project. A cache replay of the newest saved result is not kept again.
 */
export async function keepToolResult(
  tool: string,
  args: unknown,
  structured: Record<string, unknown> | undefined,
  tenant: { organizationId: string; userId: string },
) {
  if (!KEPT_TOOLS.has(tool) || !structured) return;
  // A queued task (reviews, updates) is kept when it is collected.
  if (structured.status === "processing") return;
  if (typeof args !== "object" || args === null) return;
  const input = Object.fromEntries(Object.entries(args));
  const projectId = input.projectId;
  if (typeof projectId !== "string") return;
  // meta is about the call (credits, links), not the data.
  const { meta: _meta, ...payload } = structured;
  const requestKey = await buildCacheKey(`saved:${tool}`, {
    ...input,
    projectId: undefined,
    organizationId: tenant.organizationId,
  });
  const target = TARGET_ARGS.map((key) => input[key]).find(
    (value): value is string => typeof value === "string",
  );
  // Inside the tenant, so row security confirms the project is the caller's.
  await withTenant(tenant, async () => {
    const newest = await SavedResultRepository.getNewest(projectId, [
      requestKey,
    ]);
    if (newest && JSON.stringify(newest.payload) === JSON.stringify(payload))
      return;
    await SavedResultRepository.save({
      projectId,
      kind: tool,
      target: target ?? "",
      requestKey,
      payload,
      fetchedAt: new Date().toISOString(),
      market: {
        locationCode:
          typeof input.locationCode === "number" ? input.locationCode : null,
        locationName:
          typeof input.locationName === "string" ? input.locationName : null,
        languageCode:
          typeof input.languageCode === "string" ? input.languageCode : null,
        reportedLocationCode: null,
        reportedLocationName: null,
      },
    });
  });
}
