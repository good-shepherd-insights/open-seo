/** How setup research finds competitors: searches built from the business's service and area. */
export const COMPETITOR_RESEARCH = {
  provider: "dataforseo" as const,
  // One search per template and name for the service; {service} and {area}
  // come from the business. A business that serves a whole country has no
  // area. Several names keep one odd wording from emptying the results.
  serviceNames: 3,
  // How each name is worded, so searches find businesses, not glossaries.
  serviceWording:
    "plain words a customer types into a search engine, one to four words each, with no acronyms, abbreviations, jargon or industry category codes",
  queries: {
    local: ["{service} {area}"],
    national: ["{service}"],
  },
  resultsPerSearch: 10,
  itemTypes: ["organic", "local_pack"],
  maxCompetitors: 8,
  // Waits before each retry of a provider outage, which can take tens of
  // seconds to clear. Most are not billed; a charged one is spent.
  retryDelaysMs: [2000, 4000, 8000, 16000, 30000],
  // A timeout already used the whole request budget; only the one link
  // lookup per run gets another try.
  linkLookupTimeoutRetries: 1,
  // The draft and pick models take no temperature; a fixed seed asks them,
  // best effort, for the same answers on the same input.
  seed: 1,
};
