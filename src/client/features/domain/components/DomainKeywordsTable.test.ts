// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { DomainKeywordsTable } from "./DomainKeywordsTable";

it("stacks the numbers and URL under the keyword below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const plumber = {
    keyword: "plumber",
    position: 3,
    searchVolume: 123456,
    traffic: 7890,
    cpc: 1234.56,
    url: "https://example.com/pumps",
    relativeUrl: "/pumps",
    keywordDifficulty: 40,
  };
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(DomainKeywordsTable, {
        domain: "example.com",
        rows: [
          plumber,
          { ...plumber, keyword: "valve", cpc: 0.05 },
          { ...plumber, keyword: "tap", cpc: null },
        ],
        selectedKeywords: new Set<string>(),
        visibleKeywords: ["plumber", "valve", "tap"],
        sortMode: "rank",
        currentSortOrder: "asc",
        onSortClick: () => {},
        onToggleKeyword: () => {},
      }),
    ),
  );
  for (const name of ["Rank", "Volume", "Traffic", "CPC", "URL", "Score"]) {
    const th = [...document.querySelectorAll("th")].find((el) =>
      el.textContent?.startsWith(name),
    );
    expect(th?.className, `${name} column hides below lg`).toContain(
      STACK.lg.column,
    );
  }
  const list = document.querySelector("tbody dl");
  expect(list?.className, "stacked list shows below lg").toBe(STACK.lg.list);
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
    "stacked labels",
  ).toEqual(["Rank", "Volume", "Traffic", "CPC", "Score", "URL"]);
  expect(
    [...document.querySelectorAll("tbody dl")].map(
      (row) =>
        [...row.querySelectorAll("dt")].find((dt) => dt.textContent === "CPC")
          ?.nextElementSibling?.textContent,
    ),
    "stacked CPC values: dollars to the cent, empty unchanged",
  ).toEqual(["$1,234.56", "$0.05", "-"]);
  expect(list?.textContent, "stacked URL value").toContain("/pumps");
  await act(async () => root.unmount());
});
