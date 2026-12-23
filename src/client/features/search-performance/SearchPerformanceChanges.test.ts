import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { getSearchPerformanceChanges } from "@/serverFunctions/searchPerformance";
import { BiggestChangesCard } from "./SearchPerformanceChanges";
import { changesQueryOptions } from "./searchPerformanceQueries";

// The changes are put in the cache below; the server functions need the
// Worker runtime and are never reached. The card frame's SAM tray is not under test.
vi.mock("@/serverFunctions/searchPerformance", () => ({
  getSearchPerformanceChanges: vi.fn(),
  getSearchPerformanceDetail: vi.fn(),
  getSearchPerformanceTable: vi.fn(),
}));
vi.mock("@/client/components/CardShell", () => ({
  CardShell: ({ children }: { children: ReactNode }) => children,
}));

it("keeps each change's position in the phone list, where the position column hides", () => {
  const filterInput = {
    searchType: "web",
    searchScope: "overall",
    dateRange: "last_28_days",
  } as const;
  // Typed as the server function's result: passed inline, setQueryData's
  // NoInfer parameter does not narrow the union on `connected`.
  const changes: Awaited<ReturnType<typeof getSearchPerformanceChanges>> = {
    connected: true,
    savedAt: "2026-01-15T12:00:00.000Z",
    savedArea: { locationCode: null, locationName: null },
    gained: [
      {
        key: "water heater repair",
        clicks: 120,
        prevClicks: 20,
        position: 3.2,
        prevPosition: 9.8,
      },
    ],
    lost: [
      {
        key: "tankless water heater",
        clicks: 5,
        prevClicks: 50,
        position: 12.4,
        prevPosition: null,
      },
    ],
  };
  const client = new QueryClient();
  client.setQueryData(
    changesQueryOptions("p", "query", filterInput).queryKey,
    changes,
  );
  const html = renderToStaticMarkup(
    h(
      QueryClientProvider,
      { client },
      h(BiggestChangesCard, {
        projectId: "p",
        filterInput,
        hasQueries: true,
        showPosition: true,
        comparedWith: "[previous period]",
        onSelect: () => {},
      }),
    ),
  );
  const lists = html.match(/<dl[^>]*>.*?<\/dl>/g) ?? [];
  expect(lists, "one phone list per row").toHaveLength(2);
  const text = lists.map((dl) => dl.replace(/<[^>]+>/g, " "));
  expect(text[0], "phone list shows position").toMatch(
    /Position\s+9\.8\s+→\s+to\s+3\.2/,
  );
  expect(text[1], "phone list shows position").toMatch(
    /Position\s+—\s+→\s+to\s+12\.4/,
  );
});
