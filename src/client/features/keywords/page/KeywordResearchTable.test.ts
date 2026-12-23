// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { KeywordResearchTable } from "./KeywordResearchTable";

// The table's "Ask about this" needs SAM's server functions; this test renders
// without them (as BrandLookupResults.test.ts does).
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

it("stacks the metrics under the keyword below md", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(KeywordResearchTable, {
        filteredRows: [
          {
            keyword: "boiler repair",
            searchVolume: 123456,
            trend: [],
            keywordDifficulty: 40,
            cpc: 2.25,
            competition: 0.5,
            intent: "commercial",
            parentKeyword: null,
          },
        ],
        overviewKeyword: null,
        selectedRows: new Set<string>(),
        setSelectedRows: () => {},
        sortDir: "desc",
        sortField: "searchVolume",
        toggleSort: () => {},
        isFiltered: false,
        resetFilters: () => {},
        handleRowClick: () => {},
        serpLoadingKeyword: null,
        toolbar: null,
        footer: null,
      }),
    ),
  );
  for (const name of ["Volume", "CPC", "Comp.", "Score", "Intent"]) {
    const th = [...document.querySelectorAll("th")].find((el) =>
      el.textContent?.startsWith(name),
    );
    expect(th?.className, `${name} column hides below md`).toContain(
      STACK.md.column,
    );
  }
  const list = document.querySelector("tbody dl");
  expect(list?.className, "stacked list shows below md").toContain(
    STACK.md.list,
  );
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
    "stacked labels",
  ).toEqual(["Volume", "CPC", "Comp.", "Score", "Intent"]);
  expect(list?.textContent, "stacked CPC value").toContain("$2.25");
  expect(
    list?.textContent,
    "stacked Comp. stays a plain decimal",
  ).not.toContain("$0.50");
  await act(async () => root.unmount());
});
