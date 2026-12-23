// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, expect, it, vi } from "vitest";
import { BingReport } from "./BingReport";

// bingQueries imports the server functions, which need the Worker runtime.
vi.mock("@/serverFunctions/bing", () => ({ getBingConnection: vi.fn() }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const root = createRoot(
  document.body.appendChild(document.createElement("div")),
);
afterAll(() => act(async () => root.unmount()));
const render = (report: Parameters<typeof BingReport>[0]["report"]) =>
  act(async () => root.render(h(BingReport, { report })));

it("lays out its 3 tiles in a strip that wraps, each tile growing to fill its row", async () => {
  await render(null);

  // The label itself, not its tile: a loading tile holds no other text.
  const label = [...document.querySelectorAll("div")].find(
    (el) => el.childElementCount === 0 && el.textContent === "Clicks",
  );
  const strip = label?.parentElement?.parentElement;
  expect(strip?.classList.contains("flex-wrap")).toBe(true);
  expect(
    [...(strip?.children ?? [])].map((t) => t.classList.contains("grow")),
  ).toEqual([true, true, true]);
});

it("prints the period the server wrote, not the raw window", async () => {
  await render({
    siteUrl: "https://[site]/",
    summary: {
      window: { startDate: "2026-11-22", endDate: "2026-12-19" },
      period: "Nov 22 to Dec 19, 2026",
      hasData: true,
      clicks: 0,
      impressions: 0,
    },
    queries: [],
    pages: [],
    crawlIssues: [],
  });
  expect(document.body.textContent).toContain(
    "Nov 22 to Dec 19, 2026, Bing's latest 28 days",
  );
});
