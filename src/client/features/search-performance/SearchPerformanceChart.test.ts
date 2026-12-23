import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ChartYAxis } from "@/client/components/ChartAxes";
import { SearchPerformanceChart } from "./SearchPerformanceChart";

// Recharts draws nothing without a measured container, so the value axes are
// caught as props.
const yAxes = vi.hoisted(() => {
  const props: ComponentProps<typeof ChartYAxis>[] = [];
  return props;
});
vi.mock("recharts", () => ({
  LineChart: ({ children }: { children: unknown }) => children,
  Line: () => null,
}));
vi.mock("@/client/components/ChartAxes", () => ({
  ChartGrid: () => null,
  ChartXAxis: () => null,
  ChartYAxis: (props: ComponentProps<typeof ChartYAxis>) => {
    yAxes.push(props);
    return null;
  },
}));
vi.mock("@/client/components/ui/chart", () => ({
  ChartContainer: ({ children }: { children: unknown }) => children,
  ChartTooltip: () => null,
  ChartTooltipContent: () => null,
}));

const totals = { clicks: 1, impressions: 1, ctr: 1, position: 1 };

it("sizes each value axis to its widest label", () => {
  renderToStaticMarkup(
    createElement(SearchPerformanceChart, {
      totals,
      prevTotals: totals,
      trend: [],
      prevTrend: [],
      showPosition: true,
      // One metric: the only state with a visible value axis (hide={!single}).
      initialMetrics: ["impressions"],
    }),
  );
  // Recharts measures the widest tick label instead of the fixed 44 px.
  expect(
    yAxes.map((props) => props.width),
    "Search Performance axis sized to its labels",
  ).toEqual(["auto"]);
});
