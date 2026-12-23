// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { SavedKeywordsTable } from "./SavedKeywordsTable";

it("stacks every column under the keyword below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(SavedKeywordsTable, {
        rows: [
          {
            id: "k1",
            projectId: "p1",
            keyword: "plumber near me",
            locationCode: 2840,
            languageCode: "en",
            createdAt: "2026-01-01T00:00:00Z",
            searchVolume: 1000,
            cpc: 1.5,
            competition: 0.4,
            keywordDifficulty: 30,
            intent: "commercial",
            monthlySearches: [],
            fetchedAt: null,
            tags: [],
          },
        ],
        rowSelection: {},
        sorting: [],
        isLoading: false,
        hasActiveFilters: false,
        onClearFilters: () => {},
        onRowSelectionChange: () => {},
        onSortingChange: () => {},
        toolbar: null,
        footer: null,
      }),
    ),
  );
  const hidden = [...document.querySelectorAll("thead th")]
    .filter((th) => th.className.includes(STACK.lg.column))
    .map((th) => th.textContent);
  expect(hidden).toEqual([
    "Volume",
    "CPC",
    "Competition",
    "Difficulty",
    "Intent",
    "Tags",
    "Last Fetched",
  ]);
  const list = document.querySelector("tbody dl");
  expect(list?.className, "list shows below lg").toContain("lg:hidden");
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
  ).toEqual(hidden);
  await act(async () => root.unmount());
});
