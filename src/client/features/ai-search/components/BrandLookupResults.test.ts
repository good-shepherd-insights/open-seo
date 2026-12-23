// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, expect, it, vi } from "vitest";
import { brandLookupResultSchema } from "@/types/schemas/ai-search";
import { BrandLookupResults } from "./BrandLookupResults";

// The citations table's "Ask about this" needs SAM's server functions;
// this test renders without them (as ReportBuilderCard.test.ts does).
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

const result = (over: object) =>
  brandLookupResultSchema.parse({
    query: "q",
    detectedTargetType: "keyword",
    resolvedTarget: "q",
    fetchedAt: "2026-12-01T00:00:00.000Z",
    hasData: true,
    totalMentions: 1,
    totalAiSearchVolume: 1,
    perPlatform: [],
    shareOfVoice: null,
    topPages: [],
    topQueries: [],
    monthlyVolume: [],
    ...over,
  });

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const root = createRoot(
  document.body.appendChild(document.createElement("div")),
);
afterAll(() => act(async () => root.unmount()));
const render = (over: object) =>
  act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(BrandLookupResults, { result: result(over), projectId: "p" }),
      ),
    ),
  );

it("labels the header with the scope, or the search type when unscoped", async () => {
  const chips = async (over: object) => {
    await render(over);
    const heading = document.querySelector("h2");
    return [...(heading?.parentElement?.children ?? [])]
      .slice(1)
      .map((el) => el.textContent);
  };

  expect(await chips({})).toEqual(["Keyword"]);
  expect(
    await chips({ detectedTargetType: "domain", scope: "subdomains" }),
  ).toEqual(["Subdomains"]);
  // A domain the scope parser rejects (brandLookup.ts resolveResearchTarget) has no scope.
  expect(await chips({ detectedTargetType: "domain" })).toEqual(["Domain"]);
});

it("keeps the stats box inside the card on phones when the panels share a grid", async () => {
  await render({ monthlyVolume: [{ year: 2026, month: 11, volume: 1 }] });
  // No layout in happy-dom: grid-cols-1 (minmax(0, 1fr)) is what stops the column growing past the card.
  const grid = document
    .querySelector("table")
    ?.closest(".rounded-lg")?.parentElement;
  expect(grid?.classList.contains("grid")).toBe(true);
  expect(grid?.classList.contains("grid-cols-1")).toBe(true);
});

it("stacks the counts under the platform on phones instead of a sideways scroll", async () => {
  await render({ totalMentions: 12345, totalAiSearchVolume: 987654 });
  const total = [...document.querySelectorAll("td")].find((td) =>
    td.textContent?.startsWith("Total"),
  );
  expect(
    [...(total?.querySelectorAll("dt, dd") ?? [])].map((e) => e.textContent),
  ).toEqual(["Mentions", "12,345", "AI search volume", "987,654"]);
  // Each stacked label keeps its info button.
  expect(
    [...(total?.querySelectorAll("dt") ?? [])].map(
      (dt) => !!dt.querySelector("[aria-label='More info']"),
    ),
  ).toEqual([true, true]);
  // The count columns themselves only show from sm up. Only this table's
  // headers: the citations card below renders its own table header too.
  expect(
    [...(total?.closest("table")?.querySelectorAll("th") ?? [])]
      .slice(1)
      .map((th) => th.classList.contains("sm:table-cell")),
  ).toEqual([true, true]);
});
