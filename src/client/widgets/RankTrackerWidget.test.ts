// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { WidgetTool } from "@/shared/mcp-contracts";
import type { WidgetHost } from "./host";
import { RankTrackerWidget } from "./RankTrackerWidget";

const NO_RANK = {
  position: null,
  previousPosition: null,
  rankingUrl: null,
  serpFeatures: [],
  checkedAt: null,
};
const row = (keyword: string, searchVolume: number) => ({
  trackingKeywordId: keyword,
  keyword,
  matchCase: false,
  pinned: false,
  searchVolume,
  keywordDifficulty: null,
  cpc: null,
  desktop: NO_RANK,
  mobile: NO_RANK,
});

const body = () => document.querySelector("tbody")?.textContent ?? "";

// host.call is the widget's only way to reach the server.
it("sorts from the stacked sort row without calling the server", async () => {
  const call = vi.fn();
  const host: WidgetHost = {
    snapshot: {
      context: { tool: WidgetTool.RankTracker, arguments: {} },
      data: {},
      text: "",
    },
    restore: () => {},
    call,
    open: () => {},
    busy: false,
    notice: undefined,
    error: undefined,
    isConnected: false,
  };
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(RankTrackerWidget, {
        host,
        data: {
          config: {
            id: "t1",
            domain: "example.com",
            devices: "desktop",
            locationName: null,
          },
          results: {
            rows: [
              {
                ...row("kw-small", 10),
                desktop: { ...NO_RANK, serpFeatures: ["people_also_ask"] },
              },
              row("kw-large", 500),
            ],
            totalCount: 2,
            run: null,
          },
        },
      }),
    ),
  );
  expect(body().indexOf("kw-small")).toBeLessThan(body().indexOf("kw-large"));
  // Below lg every column but the keyword hides, and each one is listed under the keyword.
  const hidden = [...document.querySelectorAll("thead th")]
    .filter((th) => th.className.includes(STACK.lg.column))
    .map((th) => th.textContent);
  expect(hidden).toEqual([
    "Position",
    "URL",
    "Volume",
    "KD",
    "CPC",
    "SERP Features",
  ]);
  const list = document.querySelector("tbody dl");
  expect(list?.className, "list shows below lg").toContain("lg:hidden");
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
  ).toEqual(hidden);

  const volume = document.querySelector<HTMLButtonElement>(
    '[aria-label="Sort"] button[aria-label="Sort by Volume"]',
  );
  // Numbers sort highest first.
  await act(async () => volume?.click());

  expect(body().indexOf("kw-large")).toBeLessThan(body().indexOf("kw-small"));
  expect(call).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});
