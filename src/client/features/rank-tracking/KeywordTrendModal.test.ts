// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type * as TrendChart from "./RankTrackingTrendChart";
import { KeywordTrendModal } from "./KeywordTrendModal";

// The history is put in the cache below; the server function needs the Worker
// runtime and is never reached.
vi.mock("@/serverFunctions/rank-tracking", () => ({
  getRankKeywordHistory: vi.fn(() => new Promise(() => {})),
}));
// The chart plays no part in the header or the table.
vi.mock("./RankTrackingTrendChart", async (importOriginal) => ({
  ...(await importOriginal<typeof TrendChart>()),
  RankTrendChart: () => null,
}));

/** Opens the dialog with two checks per device already read; returns unmount. */
async function renderOpen() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // A failed test skips its unmount; start each render from an empty page.
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(
    ["rankKeywordHistory", "p", "c", "k", 730],
    [
      { device: "desktop", checkedAt: "2026-12-01 12:00:00", position: 12 },
      { device: "mobile", checkedAt: "2026-12-01 12:00:00", position: 14 },
      { device: "desktop", checkedAt: "2026-12-08 12:00:00", position: 8 },
      { device: "mobile", checkedAt: "2026-12-08 12:00:00", position: 10 },
    ],
  );
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(KeywordTrendModal, {
          target: { trackingKeywordId: "k", keyword: "plumber annapolis" },
          projectId: "p",
          configId: "c",
          domain: "example.com",
          locationCode: 2840,
          languageCode: "en",
          serpDepth: 100,
          onClose: () => {},
        }),
      ),
    ),
  );
  return () => act(async () => root.unmount());
}

it("puts the range buttons under the title below sm", async () => {
  const unmount = await renderOpen();

  const header = document.querySelector("[data-slot=dialog-header]");
  expect(
    [
      header?.classList.contains("flex-row"),
      header?.classList.contains("sm:flex-row"),
    ],
    "header stacks below sm",
  ).toEqual([false, true]);
  // From sm up the buttons keep one line beside a long title.
  const buttons = header?.children[1];
  expect(
    buttons?.classList.contains("sm:shrink-0"),
    "range buttons don't shrink from sm",
  ).toBe(true);
  await unmount();
});

it("stacks a check's device, position and change under its date below sm", async () => {
  const unmount = await renderOpen();

  const otherCells = [
    ...document.querySelectorAll("thead th:not(:first-child)"),
    ...document.querySelectorAll("tbody td:not(:first-child)"),
  ];
  expect(otherCells).toHaveLength(3 + 4 * 3);
  for (const cell of otherCells)
    expect(
      ["hidden", "sm:table-cell"].every((c) => cell.classList.contains(c)),
      "columns hide below sm",
    ).toBe(true);
  const lists = document.querySelectorAll("tbody td:first-child dl");
  expect(lists).toHaveLength(4);
  for (const list of lists) {
    expect(list.classList.contains("sm:hidden")).toBe(true);
    // Labels take their own width on one line, so "Δ vs previous check" doesn't wrap.
    expect(
      list.classList.contains("grid-cols-[auto_1fr]"),
      "label column auto-sized",
    ).toBe(true);
    expect(
      list.classList.contains("whitespace-nowrap"),
      "labels don't wrap",
    ).toBe(true);
    // A ranked position is text-sm in the column; the list's values are all text-xs.
    expect(
      list.classList.contains("[&_dd_*]:text-xs"),
      "values at one size",
    ).toBe(true);
    // The change's fixed previous-rank width is for the column, not the list.
    expect(
      list.classList.contains("[&_dd_.w-6]:w-auto"),
      "change starts at the value edge",
    ).toBe(true);
    expect(
      [...list.querySelectorAll("dt")].map((el) => el.textContent),
    ).toEqual(["Device", "Position", "Δ vs previous check"]);
  }
  // Newest first: mobile's second check, 14 then 10.
  const [device, position, change] = [
    ...(lists[0]?.querySelectorAll("dd") ?? []),
  ].map((el) => el.textContent);
  expect([device, position]).toEqual(["Mobile", "10"]);
  expect(change).toMatch(/14.*10/);
  // The arrow in "14 → 10" is shown: no class on it or its value hides it,
  // and no list rule reaches into the values to hide parts of them.
  const arrow = [...(lists[0]?.querySelectorAll("dd span") ?? [])].find(
    (el) => el.textContent === "→",
  );
  expect(arrow, "arrow shown in the change").toBeDefined();
  const classes: string[] = [];
  for (let el = arrow ?? null; el && el.tagName !== "DL"; el = el.parentElement)
    classes.push(...el.classList);
  expect(
    classes.filter((c) => /(^|:)(hidden|sr-only)$/.test(c)),
    "arrow not hidden",
  ).toEqual([]);
  expect(
    classes.filter((c) => /(^|:)invisible$|opacity-0/.test(c)),
    "arrow not invisible",
  ).toEqual([]);
  expect(
    [...(lists[0]?.classList ?? [])].filter((c) =>
      /^\[&_dd.*\]:(hidden|invisible|sr-only|opacity-0)$/.test(c),
    ),
    "no list rule hides part of a value",
  ).toEqual([]);
  // A first check's lone pill: its two placeholders are for the column and hide below sm.
  const placeholders = lists[3]?.querySelectorAll("dd [aria-hidden]") ?? [];
  expect(placeholders).toHaveLength(2);
  for (const el of placeholders)
    expect(
      el.classList.contains("max-sm:hidden"),
      "placeholders hidden in the list",
    ).toBe(true);
  await unmount();
});
