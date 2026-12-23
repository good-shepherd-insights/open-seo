import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ChartXAxis, ChartYAxis } from "@/client/components/ChartAxes";
import type { ChartTooltipContent } from "@/client/components/ui/chart";
import type { BrandLookupResult } from "@/types/schemas/ai-search";
import { BrandLookupMentionTrendCard } from "./BrandLookupMentionTrendCard";

// Recharts draws nothing without a measured container, so the chart's data,
// the axes and the tooltip are caught as props: their formatters applied to
// that data are what the chart prints.
const seen = vi.hoisted(() => {
  const props: {
    data?: { label: string; volume: number }[];
    x?: ComponentProps<typeof ChartXAxis>;
    y?: ComponentProps<typeof ChartYAxis>;
    tooltip?: ComponentProps<typeof ChartTooltipContent>;
  } = {};
  return props;
});
vi.mock("recharts", () => ({
  LineChart: ({
    data,
    children,
  }: {
    data: { label: string; volume: number }[];
    children: unknown;
  }) => {
    seen.data = data;
    return children;
  },
  Line: () => null,
}));
vi.mock("@/client/components/ChartAxes", () => ({
  ChartGrid: () => null,
  ChartXAxis: (props: ComponentProps<typeof ChartXAxis>) => {
    seen.x = props;
    return null;
  },
  ChartYAxis: (props: ComponentProps<typeof ChartYAxis>) => {
    seen.y = props;
    return null;
  },
}));
vi.mock("@/client/components/ui/chart", () => ({
  ChartContainer: ({ children }: { children: unknown }) => children,
  ChartTooltip: ({ content }: { content: unknown }) => content,
  ChartTooltipContent: (props: ComponentProps<typeof ChartTooltipContent>) => {
    seen.tooltip = props;
    return null;
  },
}));

const result: BrandLookupResult = {
  query: "example.com",
  detectedTargetType: "domain",
  resolvedTarget: "example.com",
  scope: null,
  aggregatesAreDomainLevel: false,
  fetchedAt: "2026-12-01T00:00:00.000Z",
  hasData: true,
  totalMentions: 1,
  totalAiSearchVolume: 1,
  perPlatform: [],
  shareOfVoice: null,
  topPages: [],
  topQueries: [],
  monthlyVolume: [{ year: 2026, month: 8, volume: 80000 }],
};

it("prints counts and months the way its tooltip does, on an axis sized to its labels", () => {
  renderToStaticMarkup(createElement(BrandLookupMentionTrendCard, { result }));
  const august = new Date(2026, 7, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
  const [point] = seen.data ?? [];
  expect(
    seen.y?.tickFormatter?.(point?.volume, 0),
    "ticks print counts with separators",
  ).toBe("80,000");
  expect(
    seen.x?.tickFormatter?.(point?.label, 0),
    "months in words on the x axis",
  ).toBe(august);
  expect(
    seen.tooltip?.labelFormatter?.(point?.label, []),
    "months in words in the tooltip title",
  ).toBe(august);
  // Recharts measures the widest tick label instead of the fixed 44 px.
  expect(seen.y?.width, "Mentions axis sized to its labels").toBe("auto");
});
