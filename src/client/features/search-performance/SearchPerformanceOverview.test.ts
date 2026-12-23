import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Report } from "./SearchPerformanceColumns";
import { SearchPerformanceOverview } from "./SearchPerformanceOverview";

vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));
vi.mock("./SearchPerformanceChart", () => ({
  SearchPerformanceChart: () => null,
}));
vi.mock("./SearchPerformanceChanges", () => ({
  BiggestChangesCard: ({ comparedWith }: { comparedWith: string }) =>
    comparedWith,
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

it("names the previous period in words, on the stored days", () => {
  // West of UTC whatever TZ the run has, so a date-only string read in local time would print the day before.
  vi.stubEnv("TZ", "America/New_York");
  // The pin only counts if Date follows it.
  expect(new Date(2026, 9, 25).getTimezoneOffset()).toBe(240);
  const html = renderToStaticMarkup(
    createElement(SearchPerformanceOverview, {
      projectId: "p",
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the range is read once the chart is mocked
      report: {
        range: {
          startDate: "2026-11-22",
          endDate: "2026-12-19",
          prevStartDate: "2026-10-25",
          prevEndDate: "2026-11-21",
        },
      } as unknown as Report,
      filterInput: {
        searchType: "web",
        searchScope: "overall",
        dateRange: "last_28_days",
      },
      hasQueries: true,
      showPosition: true,
      isPlaceholderData: false,
      onSelect: () => {},
    }),
  );

  expect(html).toContain("Compared with Oct 25 to Nov 21, 2026");
});
