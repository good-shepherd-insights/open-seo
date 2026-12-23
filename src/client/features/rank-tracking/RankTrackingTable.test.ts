// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { RankTrackingTable } from "./RankTrackingTable";

// The table's server calls need the Worker runtime and are never reached here.
vi.mock("@/serverFunctions/rank-tracking", () => ({
  removeTrackingKeywords: vi.fn(),
  setTrackingKeywordsPinned: vi.fn(),
  getRankKeywordHistory: vi.fn(),
}));

const NO_RANK = {
  position: null,
  previousPosition: null,
  rankingUrl: null,
  serpFeatures: [],
  checkedAt: null,
};

it("stacks every column under the keyword below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(RankTrackingTable, {
          totalCount: 1,
          rows: [
            {
              trackingKeywordId: "k1",
              keyword: "plumber near me",
              matchCase: false,
              pinned: false,
              searchVolume: 1000,
              keywordDifficulty: 30,
              cpc: 1.5,
              desktop: { ...NO_RANK, serpFeatures: ["people_also_ask"] },
              mobile: NO_RANK,
            },
          ],
          showDesktop: true,
          showMobile: false,
          sorting: [],
          pageResetKey: "",
          onSortingChange: () => {},
          domain: "example.com",
          configId: "c1",
          projectId: "p1",
          locationCode: 2840,
          languageCode: "en",
          locationName: null,
          serpDepth: 100,
          onAddKeywords: () => {},
          onClearFilters: () => {},
        }),
      ),
    ),
  );
  const hidden = [...document.querySelectorAll("thead th")]
    .filter((th) => th.className.includes(STACK.lg.column))
    .map((th) => th.textContent);
  expect(hidden).toEqual([
    "Position",
    "URL",
    "Volume",
    "KD",
    "CPC",
    "SERP Features",
  ]);
  const list = document.querySelector("tbody dl");
  expect(list?.className, "list shows below lg").toContain("lg:hidden");
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
  ).toEqual(hidden);
  await act(async () => root.unmount());
});
