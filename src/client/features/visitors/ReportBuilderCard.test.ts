// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ReportBuilderCard } from "./ReportBuilderCard";

// The card's "Ask about this" needs the router and SAM's server functions;
// this test renders without them (as googleSetupState.test.ts does).
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@/serverFunctions/ga4", () => ({
  runGa4BuilderReport: vi.fn(async () => ({
    propertyDisplayName: "example.com - GA4",
    propertyTimeZone: "UTC",
    dateRange: { startDate: "2026-11-23", endDate: "2026-12-20" },
    splitBy: "pagePath",
    metrics: ["totalUsers", "sessions"],
    rows: [{ value: "/a", metrics: { totalUsers: 1200, sessions: 3400 } }],
    totalRowCount: 1,
    warnings: [],
  })),
}));

it("stacks every count under the row's first cell on phones", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(ReportBuilderCard, { projectId: "p", property: "example.com" }),
      ),
    ),
  );
  const run = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Run",
  );
  await act(async () => run?.click());
  // React Query hands the report to the page on a later timer tick, so wait
  // for the table the person sees before reading anything in it.
  await vi.waitFor(() =>
    expect(
      document.querySelector("tbody td:first-child dl"),
      "the report table shows after Run",
    ).not.toBeNull(),
  );

  const metricCells = [
    ...document.querySelectorAll("thead th:not(:first-child)"),
    ...document.querySelectorAll("tbody td:not(:first-child)"),
  ];
  expect(metricCells).toHaveLength(4);
  for (const cell of metricCells) {
    expect(cell.classList.contains("hidden")).toBe(true);
    expect(cell.classList.contains("md:table-cell")).toBe(true);
  }
  const stacked = document.querySelector("tbody td:first-child dl");
  expect(
    [...(stacked?.querySelectorAll("dt, dd") ?? [])].map(
      (el) => el.textContent,
    ),
  ).toEqual(["Visitors", "1,200", "Visits", "3,400"]);
  // The table lines up with the card's text edge, as CardTable does in other cards.
  const table = document.querySelector("table");
  expect(table?.classList.contains("[&_td:first-child]:pl-0")).toBe(true);
  expect(table?.classList.contains("[&_th:first-child]:pl-0")).toBe(true);
  await act(async () => root.unmount());
});
