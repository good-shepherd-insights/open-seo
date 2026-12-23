// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { KeywordResearchResults } from "./KeywordResearchResults";
import type { KeywordResearchControllerState } from "./types";

// Only the detail panel is under test: the keyword list, the SERP card, SAM's
// button and the keyword server functions are stubbed (the area field imports
// them), so nothing here needs the Worker runtime or a router.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@/client/features/keywords/state/keywordControllerInternals", () => ({
  useKeywordSearchParams: () => () => {},
}));
vi.mock("@/serverFunctions/keywords", () => ({}));
vi.mock("@/serverFunctions/serp-locations", () => ({}));
vi.mock("./KeywordResearchTable", () => ({ KeywordResearchTable: () => null }));
vi.mock("@/client/features/keywords/components/SerpAnalysisCard", () => ({
  SerpAnalysisCard: () => null,
}));

const keyword = {
  keyword: "boiler repair",
  searchVolume: 1200,
  trend: [{ year: 2026, month: 1, searchVolume: 1000 }],
  keywordDifficulty: 40,
  cpc: 2.25,
  competition: 0.5,
  intent: "commercial",
  parentKeyword: null,
} as const;

const controller = (mobileTab: "keywords" | "serp") =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the page reads with the table and SERP card stubbed
  ({
    mobileTab,
    setMobileTab: () => {},
    overviewKeyword: keyword,
    rows: [keyword],
    filteredRows: [keyword],
    selectedRows: new Set<string>(),
    selectedKeywordRows: [],
    activeFilterCount: 0,
    showFilters: false,
    setSelectedRows: () => {},
    setShowFilters: () => {},
    lastSearchLocationCode: 2840,
    locationName: "United States",
    projectId: "p",
    savedAt: null,
    serpResults: [],
  }) as unknown as KeywordResearchControllerState;

it("shows the keyword overview on the phone SERP tab from the saved row", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(KeywordResearchResults, { controller: controller("keywords") }),
    ),
  );
  await act(async () =>
    root.render(h(KeywordResearchResults, { controller: controller("serp") })),
  );
  const name = [...document.querySelectorAll("h2")].find(
    (e) => e.textContent === "boiler repair",
  );
  const hiddenAbove = [];
  for (let el = name?.parentElement; el; el = el.parentElement)
    if (el.classList.contains("hidden")) hiddenAbove.push(el.className);
  expect(
    name && hiddenAbove,
    "overview card shows on the phone SERP tab",
  ).toEqual([]);
  await act(async () => root.unmount());
});
