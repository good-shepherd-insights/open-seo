/** How setup research finds competitors: searches built from the business's service and area. */
export const COMPETITOR_RESEARCH: {
  provider: "dataforseo";
  /**
   * One search per template; {service} and {area} come from the business.
   * A business that serves a whole country has no area, so no "near".
   */
  queries: { local: readonly string[]; national: readonly string[] };
  resultsPerSearch: number;
  itemTypes: readonly string[];
  maxCompetitors: number;
} = {
  provider: "dataforseo",
  queries: {
    local: ["{service} {area}", "best {service} near {area}"],
    national: ["{service}", "best {service}"],
  },
  resultsPerSearch: 10,
  itemTypes: ["organic", "local_pack"],
  maxCompetitors: 8,
};
