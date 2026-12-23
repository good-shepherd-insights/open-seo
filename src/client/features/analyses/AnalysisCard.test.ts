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

const result: AnalysisResult = {
  status: "ready",
  period: "p",
  tiles: [],
  findings: [],
  tables: [
    {
      title: "Pages losing traffic",
      columns: [
        { header: "Page" },
        { header: "Lost", right: true },
        { header: "Likely why" },
      ],
      rows: [["/a", "40%", "Ranking loss"]],
      empty: "",
    },
  ],
  limits: [],
};

/** Renders the card with `data` already read; returns unmount. */
async function renderRead(data: AnalysisResult = result) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // A failed test skips its unmount; start each render from an empty page.
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(["analysis", "p", "traffic_drop"], data);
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
  return () => act(async () => root.unmount());
}

it("hides every column but the first below lg", async () => {
  const unmount = await renderRead();

  const otherCells = [
    ...document.querySelectorAll("thead th:not(:first-child)"),
    ...document.querySelectorAll("tbody td:not(:first-child)"),
  ];
  expect(otherCells, "other cells").toHaveLength(4);
  for (const cell of otherCells) {
    expect([...cell.classList], "other columns hide below lg").toEqual(
      expect.arrayContaining(["hidden", "lg:table-cell"]),
    );
  }
  await unmount();
});

it("lists the row's other values under its first cell below lg", async () => {
  const unmount = await renderRead();

  const stacked = document.querySelector("tbody td:first-child dl");
  expect(
    stacked?.classList.contains("lg:hidden"),
    "stacked list shows below lg",
  ).toBe(true);
  expect(
    [...(stacked?.querySelectorAll("dt, dd") ?? [])].map(
      (el) => el.textContent,
    ),
    "stacked values",
  ).toEqual(["Lost", "40%", "Likely why", "Ranking loss"]);
  await unmount();
});

it("gives a wide value its own line and label, and keeps short text beside its label", async () => {
  const unmount = await renderRead({
    ...result,
    tables: [
      {
        title: "Searches split across pages",
        columns: [
          { header: "Search" },
          { header: "Pages and their share", wide: true },
          { header: "Kind" },
        ],
        rows: [["plumber", "/a 60%, /b 40%", "Spike"]],
        empty: "",
      },
    ],
  });

  const [pagesLabel, kindLabel] = document.querySelectorAll("dl dt");
  const [pages, kind] = document.querySelectorAll("dl dd");
  expect(pagesLabel?.classList.contains("col-span-2")).toBe(true);
  expect(pages?.classList.contains("col-span-2")).toBe(true);
  expect(kindLabel?.classList.contains("col-span-2")).toBe(false);
  expect(kind?.classList.contains("col-span-2")).toBe(false);
  await unmount();
});

it("keeps the read time on one line", async () => {
  const unmount = await renderRead();

  const meta = document.querySelector("[data-slot=card-description]");
  const time = meta?.textContent?.match(/Read at (.*)$/)?.[1];
  expect(time, "read time").toMatch(/\d/);
  expect(time, "read time keeps its AM/PM").not.toContain(" ");
  await unmount();
});

it.each([2, 4])(
  "lays out %i tiles in a strip that wraps, each tile growing to fill its row",
  async (count) => {
    const tiles = ["A", "B", "C", "D"]
      .slice(0, count)
      .map((label) => ({ label, value: "1,234", detail: "d" }));
    const unmount = await renderRead({ ...result, tiles });

    const label = [...document.querySelectorAll("div")].find(
      (el) => el.textContent === "A",
    );
    const strip = label?.parentElement?.parentElement;
    expect(strip?.classList.contains("flex-wrap")).toBe(true);
    expect(
      [...(strip?.children ?? [])].map((t) => t.classList.contains("grow")),
    ).toEqual(Array(count).fill(true));
    await unmount();
  },
);
