// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SearchPerformanceDetailSheet } from "./SearchPerformanceDetailSheet";
import { detailQueryOptions } from "./searchPerformanceQueries";

// The detail is put in the cache below; the server functions need the Worker
// runtime and are never reached. The chart and the save/track actions are not under test.
vi.mock("@/serverFunctions/searchPerformance", () => ({
  getSearchPerformanceChanges: vi.fn(),
  getSearchPerformanceDetail: vi.fn(),
  getSearchPerformanceTable: vi.fn(),
}));
vi.mock("@/serverFunctions/keywords", () => ({ saveKeywords: vi.fn() }));
// CardShell's "Ask about this" reaches SAM's server functions.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("./TrackRankingsMenu", () => ({ TrackRankingsMenu: () => null }));
vi.mock("./SearchPerformanceChart", () => ({
  SearchPerformanceChart: () => null,
}));

const LONG = "emergencywaterheaterrepairannapolismarylandsamedaytechnician";

it("keeps each related row's impressions under its key on phones, where the column hides", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const filterInput = {
    searchType: "web",
    searchScope: "overall",
    dateRange: "last_28_days",
  } as const;
  const selection = {
    dimension: "page",
    key: "https://example.com/services",
  } as const;
  const totals = { clicks: 10, impressions: 100, ctr: 0.1, position: 4 };
  const client = new QueryClient();
  client.setQueryData(
    detailQueryOptions("p", selection, filterInput).queryKey,
    {
      connected: true,
      savedAt: "2026-01-15T12:00:00.000Z",
      savedArea: { locationCode: null, locationName: null },
      totals,
      prevTotals: totals,
      trend: [],
      prevTrend: [],
      related: [
        {
          key: LONG,
          clicks: 12,
          impressions: 123_456,
          ctr: 0.0001,
          position: 3.2,
        },
      ],
    },
  );
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(SearchPerformanceDetailSheet, {
          projectId: "p",
          selection,
          filterInput,
          hasQueries: true,
          showPosition: true,
          periodLabel: "Last 28 days",
          onClose: () => {},
        }),
      ),
    ),
  );
  const list = document.querySelector("td dl");
  expect(
    list?.textContent?.replace(/\s+/g, " "),
    "phone list shows impressions",
  ).toBe("Impressions123,456");
  await act(async () => root.unmount());
});
