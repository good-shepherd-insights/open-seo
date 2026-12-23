// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { PromptResearchTable } from "./PromptResearchTable";

it("stacks the source count under the prompt below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(PromptResearchTable, {
        prompts: [
          {
            text: "best plumber near me",
            variants: [],
            sources: [
              {
                domain: "example.com",
                url: "https://example.com/a",
                title: null,
                own: true,
              },
            ],
            ownDomainCited: true,
            brandMentioned: false,
            tracked: false,
          },
        ],
        rowSelection: {},
        onRowSelectionChange: () => {},
        empty: { title: "None" },
      }),
    ),
  );
  const th = [...document.querySelectorAll("th")].find(
    (el) => el.textContent === "Sources",
  );
  expect(th?.className, "Sources column hides below lg").toContain(
    STACK.lg.column,
  );
  const list = document.querySelector("tbody dl");
  expect(list?.className, "stacked list shows below lg").toBe(STACK.lg.list);
  expect(list?.querySelector("dt")?.textContent, "stacked label").toBe(
    "Sources",
  );
  expect(list?.textContent, "stacked count and You badge").toBe(
    "Sources1 sourceYou",
  );
  await act(async () => root.unmount());
});
