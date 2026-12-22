// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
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

it("labels the header with the scope, or the search type when unscoped", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  const chips = async (over: object) => {
    await act(async () =>
      root.render(
        h(
          QueryClientProvider,
          { client: new QueryClient() },
          h(BrandLookupResults, { result: result(over), projectId: "p" }),
        ),
      ),
    );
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
  await act(async () => root.unmount());
});
