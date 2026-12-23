// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import type { TableOptions } from "@tanstack/react-table";
import { expect, it, vi } from "vitest";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { STACK } from "@/client/components/table/stacked";
import type { BrandLookupResult } from "@/types/schemas/ai-search";
import { CitationTabsCard } from "./BrandLookupCitationsCard";
import {
  buildTopPagesColumns,
  buildTopQueriesColumns,
} from "./BrandLookupCitationTables";

// The prompt links need no router here.
vi.mock("@tanstack/react-router", () => ({
  Link: (props: object) => h("a", props),
}));
// The card's "Ask about this" needs SAM's server functions; this test renders
// without them (as BrandLookupResults.test.ts does).
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// Renders the columns as BrandLookupCitationsCard does, at its stackAt.
async function render<T>(
  columns: TableOptions<T>["columns"],
  data: T[],
  stackAt: "md" | "lg",
) {
  function Table() {
    const table = useDataTable({ data, columns });
    return h(DataTable<T>, { table, empty: { title: "None" }, stackAt });
  }
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => root.render(h(Table)));
  return root;
}

const headerClass = (name: string) =>
  [...document.querySelectorAll("th")].find((th) =>
    th.textContent?.toLowerCase().startsWith(name.toLowerCase()),
  )?.className;
const stacked = () => {
  const list = document.querySelector("tbody dl");
  return {
    className: list?.className,
    labels: [...(list?.querySelectorAll("dt") ?? [])].map(
      (dt) => dt.textContent,
    ),
    text: list?.textContent,
  };
};

const page: BrandLookupResult["topPages"][number] = {
  url: "https://example.com/guide",
  domain: "example.com",
  platform: "google",
  mentions: 1,
  capturedVolume: 123456,
  keywords: [{ question: "best plumber", aiSearchVolume: 10 }],
};

it("stacks platform, volume and prompts under the cited source below lg", async () => {
  const root = await render(
    buildTopPagesColumns({
      showPlatform: true,
      targetDomain: null,
      projectId: "p",
      brand: "",
    }),
    [page],
    "lg",
  );
  for (const name of ["Platform", "Cited for", "Source vol."])
    expect(headerClass(name), `${name} column hides below lg`).toContain(
      STACK.lg.column,
    );
  const list = stacked();
  expect(list.className, "stacked list shows below lg").toBe(STACK.lg.list);
  expect(list.labels, "stacked labels").toEqual([
    "Platform",
    "Source vol.",
    "Cited for",
  ]);
  expect(list.text, "stacked prompt").toContain("best plumber");
  await act(async () => root.unmount());
});

it("stacks platform and AI search volume under the query below md", async () => {
  const query: BrandLookupResult["topQueries"][number] = {
    question: "who fixes boilers",
    platform: "chat_gpt",
    aiSearchVolume: 654321,
    firstSeenAt: null,
    lastSeenAt: null,
    citedSources: [],
    brandsMentioned: [],
  };
  const root = await render(
    buildTopQueriesColumns({ showPlatform: true, projectId: "p", brand: "" }),
    [query],
    "md",
  );
  for (const name of ["Platform", "AI search vol."])
    expect(headerClass(name), `${name} column hides below md`).toContain(
      STACK.md.column,
    );
  const list = stacked();
  expect(list.className, "stacked list shows below md").toBe(STACK.md.list);
  expect(list.labels, "stacked labels").toEqual(["Platform", "AI search vol."]);
  expect(list.text, "stacked volume").toContain("654");
  await act(async () => root.unmount());
});

// The card itself, as the results page renders it, with its own stackAt per tab.
const cardResult: BrandLookupResult = {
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
  topPages: [page],
  topQueries: [],
  monthlyVolume: [],
};

async function renderCard() {
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(CitationTabsCard, { result: cardResult, projectId: "p" }),
      ),
    ),
  );
  return root;
}

it("stacks the card's cited sources table below lg", async () => {
  const root = await renderCard();
  const tab = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (el) => el.textContent === "Cited sources",
  );
  await act(async () => tab?.click());
  expect(
    headerClass("Source vol."),
    "cited sources table stacks below lg",
  ).toContain(STACK.lg.column);
  await act(async () => root.unmount());
});

it("stacks the card's queries table below md", async () => {
  const root = await renderCard();
  expect(
    headerClass("AI search vol."),
    "queries table stacks below md",
  ).toContain(STACK.md.column);
  await act(async () => root.unmount());
});
