// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { DomainKeywordsTable } from "./DomainKeywordsTable";

it("stacks the numbers and URL under the keyword below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(DomainKeywordsTable, {
        domain: "example.com",
        rows: [
          {
            keyword: "plumber",
            position: 3,
            searchVolume: 123456,
            traffic: 7890,
            cpc: 1.5,
            url: "https://example.com/pumps",
            relativeUrl: "/pumps",
            keywordDifficulty: 40,
          },
        ],
        selectedKeywords: new Set<string>(),
        visibleKeywords: ["plumber"],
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
  expect(list?.textContent, "stacked CPC value").toContain("$1.50");
  expect(list?.textContent, "stacked URL value").toContain("/pumps");
  await act(async () => root.unmount());
});
