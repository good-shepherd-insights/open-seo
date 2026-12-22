// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { KeywordResearchRow } from "@/types/keywords";
import { useKeywordResearchController } from "./useKeywordResearchController";

// The server functions and the router are the hook's only boundaries.
vi.mock("@/serverFunctions/keywords", () => ({
  researchKeywords: vi.fn(),
  getSerpAnalysis: vi.fn(),
  saveKeywords: vi.fn(),
  getKeywordArea: vi.fn(),
}));
vi.mock("@/serverFunctions/projects", () => ({ getProjects: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => () => {} }));

// Only the keyword is read on a tap; the rest is the type's required shape.
const row: KeywordResearchRow = {
  keyword: "seo",
  searchVolume: null,
  trend: [],
  keywordDifficulty: null,
  cpc: null,
  competition: null,
  intent: "informational",
};

it("opens the SERP tab on a row tap and returns to keywords on a new search", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  let controller!: ReturnType<typeof useKeywordResearchController>;
  function Probe({ keywordInput }: { keywordInput: string }) {
    controller = useKeywordResearchController({
      projectId: "p",
      keywordInput,
      locationCode: 2840,
      displayedLocationCode: 2840,
      locationName: undefined,
      setPreferredLocationCode: () => {},
      resultLimit: 150,
      keywordMode: "auto",
      clickstream: false,
      groupKeywords: false,
      sortField: "searchVolume",
      sortDir: "desc",
      onFormSubmit: () => {},
    });
    return null;
  }
  const client = new QueryClient();
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(QueryClientProvider, { client }, h(Probe, { keywordInput: "" })),
    ),
  );
  expect(controller.mobileTab).toBe("keywords");

  await act(async () => controller.handleRowClick(row));
  expect(controller.mobileTab).toBe("serp");

  await act(async () => controller.setMobileTab("keywords"));
  await act(async () => controller.handleRowClick(row));
  expect(controller.mobileTab).toBe("serp");

  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(Probe, { keywordInput: "seo tools" }),
      ),
    ),
  );
  expect(controller.mobileTab).toBe("keywords");
  await act(async () => root.unmount());
});
