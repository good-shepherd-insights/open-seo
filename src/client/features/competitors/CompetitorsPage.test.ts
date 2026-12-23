// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { CompetitorComparison } from "@/server/features/competitors/CompetitorsService";
import { CompetitorsPage } from "./CompetitorsPage";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => h("a", null, children),
  createLink: (component: unknown) => component,
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));
// The server functions need the Worker runtime; the page reads the seeded cache.
vi.mock("@/serverFunctions/competitors", () => ({
  getCompetitorComparison: vi.fn(),
}));
vi.mock("@/serverFunctions/projectContext", () => ({
  getProjectContext: vi.fn(),
  updateProjectContext: vi.fn(),
}));
// Its keyword-area hooks pull in server code; the page only uses areaLabel, for rankings.
vi.mock("@/client/features/keywords/page/KeywordAreaField", () => ({
  areaLabel: String,
}));

const site = (domain: string, isProject: boolean, position: number) => ({
  domain,
  isProject,
  overviews: [],
  backlinks: [],
  keywords: {
    fetchedAt: "2026-12-20T14:00:00.000Z",
    rows: [{ keyword: "water heater repair", position, searchVolume: 1200 }],
  },
});

it("lists each keyword gap's numbers under the keyword", () => {
  const client = new QueryClient();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the page reads
  const comparison = {
    market: { locationCode: 2840, name: null },
    sites: [site("you.com", true, 9), site("rival.com", false, 3)],
    rankings: null,
  } as unknown as CompetitorComparison;
  client.setQueryData(["competitorComparison", "p"], comparison);
  document.body.innerHTML = renderToStaticMarkup(
    h(QueryClientProvider, { client }, h(CompetitorsPage, { projectId: "p" })),
  );

  const card = [...document.querySelectorAll("[data-slot=card]")].find(
    (element) =>
      element.querySelector("[data-slot=card-title]")?.textContent ===
      "Keyword gaps",
  );
  const list = card?.querySelector("tbody td:first-child dl");
  expect(
    [...(list?.children ?? [])].map((item) => item.textContent),
    "gap numbers listed under the keyword",
  ).toEqual(["Searches a month", "1,200", "rival.com", "3", "you.com", "9"]);
});
