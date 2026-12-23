import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import {
  buildDimensionColumns,
  buildStrikingColumns,
} from "./SearchPerformanceColumns";
import {
  DimensionTable,
  StrikingDistanceTable,
} from "./SearchPerformanceParts";

// The table module's save and track actions need server functions this render never calls.
vi.mock("@/serverFunctions/keywords", () => ({ saveKeywords: vi.fn() }));
vi.mock("./TrackRankingsMenu", () => ({ TrackRankingsMenu: () => null }));

const LONG =
  "https://www.emergencywaterheaterrepairannapolismarylandsameday.com/services/emergency-water-heater-repair";

// Renders one column's cell for a row, the way the table calls it.
function cellHtml<T>(columns: ColumnDef<T>[], key: keyof T & string, row: T) {
  const column = columns.find(
    (c) => "accessorKey" in c && c.accessorKey === key,
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the cells read only getValue and row.original
  const cell = column?.cell as (context: unknown) => ReactNode;
  return renderToStaticMarkup(
    cell({
      getValue: () => row[key],
      row: { original: row },
    }),
  );
}

const DIMENSION_ROW = {
  key: LONG,
  clicks: 1_234_567,
  prevClicks: 1_000,
  impressions: 9_876_543,
  ctr: 0.125,
  position: 3.2,
};

it("shows long searches and pages in full, never cut off", () => {
  const dimension = cellHtml(
    buildDimensionColumns("Page", true),
    "key",
    DIMENSION_ROW,
  );
  const striking = buildStrikingColumns({ current: null });
  const row = {
    query: LONG,
    page: LONG,
    impressions: 60,
    clicks: 1,
    position: 8,
  };
  const query = cellHtml(striking, "query", row);
  const page = cellHtml(striking, "page", row);

  for (const html of [dimension, query, page]) {
    expect(html).not.toContain("truncate");
    expect(html).toContain("[overflow-wrap:anywhere]");
    // The full value stays in a tooltip as well.
    expect(html).toContain(`title="${LONG}"`);
  }
});

it("stacks a row's numbers under its key below md", () => {
  const columns = buildDimensionColumns("Query", true);
  const html = cellHtml(columns, "key", DIMENSION_ROW);

  expect(html).toMatch(/<dl class="[^"]*md:hidden[^"]*">/);
  for (const value of [
    '<dt>Clicks</dt><dd class="tabular-nums">1,234,567</dd>',
    "+1,233,567",
    '<dt>Impressions</dt><dd class="tabular-nums">9,876,543</dd>',
    '<dt>CTR</dt><dd class="tabular-nums">12.5%</dd>',
    '<dt>Position</dt><dd class="tabular-nums">3.2</dd>',
  ])
    expect(html).toContain(value);
  // The number columns hide while stacked, so the sort row offers their sorting.
  expect(
    columns
      .filter((c) => !("accessorKey" in c && c.accessorKey === "key"))
      .every((c) => c.meta?.hiddenWhenStacked),
  ).toBe(true);
  // No position column, no stacked position.
  expect(
    cellHtml(buildDimensionColumns("Query", false), "key", DIMENSION_ROW),
  ).not.toContain("Position");
});

it("stacks the queries and pages table below md, where its columns stack", () => {
  const html = renderToStaticMarkup(
    h(DimensionTable, {
      rows: [DIMENSION_ROW],
      keyLabel: "Query",
      showPosition: true,
      isFiltered: false,
      isPastEnd: false,
      onClearFilters: () => {},
      onFirstPage: () => {},
      selectedKey: null,
      onSelect: () => {},
    }),
  );
  expect(html, "search performance table stacks below md").toContain(
    "hidden md:table-cell",
  );
  expect(html, "search performance table stacks below md").not.toContain(
    "hidden sm:table-cell",
  );
});

it("stacks the striking distance table below lg, so the page never squeezes beside its query", () => {
  const html = renderToStaticMarkup(
    h(
      QueryClientProvider,
      { client: new QueryClient() },
      h(StrikingDistanceTable, {
        projectId: "p",
        rows: [
          { query: "q", page: LONG, impressions: 60, clicks: 1, position: 8 },
        ],
        page: 1,
        pageSize: 25,
        onPageChange: () => {},
        onPageSizeChange: () => {},
        isFiltered: false,
        onClearFilters: () => {},
      }),
    ),
  );
  expect(html, "striking table stacks below lg").toContain(
    "hidden lg:table-cell",
  );
  expect(html, "striking table stacks below lg").not.toMatch(
    /hidden (sm|md):table-cell/,
  );
  expect(html, "striking list shows below lg").toMatch(
    /<dl class="[^"]*lg:hidden[^"]*">/,
  );
});
