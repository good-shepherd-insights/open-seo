// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { AnalysisResult } from "@/shared/analyses";
import { AnalysisCard } from "./AnalysisCard";

// The card's "Ask about this" needs SAM's server functions, and Read now calls
// runAnalysis; these tests read a result already in the cache, so need neither.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@/serverFunctions/analyses", () => ({ runAnalysis: vi.fn() }));

const tile = (label: string) => ({ label, value: "1,234", detail: "d" });

it.each([2, 4])(
  "lays out %i tiles in a strip that wraps, each tile growing to fill its row",
  async (count) => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    document.body.innerHTML = "";
    const client = new QueryClient();
    const result: AnalysisResult = {
      status: "ready",
      period: "p",
      tiles: ["A", "B", "C", "D"].slice(0, count).map(tile),
      findings: [],
      tables: [],
      limits: [],
    };
    client.setQueryData(["analysis", "p", "traffic_drop"], result);
    const root = createRoot(
      document.body.appendChild(document.createElement("div")),
    );
    await act(async () =>
      root.render(
        h(
          QueryClientProvider,
          { client },
          h(AnalysisCard, {
            projectId: "p",
            analysisId: "traffic_drop",
            siteLabel: null,
          }),
        ),
      ),
    );

    const label = [...document.querySelectorAll("div")].find(
      (el) => el.textContent === "A",
    );
    const strip = label?.parentElement?.parentElement;
    expect(strip?.classList.contains("flex-wrap")).toBe(true);
    expect(
      [...(strip?.children ?? [])].map((t) => t.classList.contains("grow")),
    ).toEqual(Array(count).fill(true));
    await act(async () => root.unmount());
  },
);
