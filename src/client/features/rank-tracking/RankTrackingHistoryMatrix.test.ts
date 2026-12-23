// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { RankTrackingHistoryMatrix } from "./RankTrackingHistoryMatrix";

const cell = (runId: string, checkedAt: string, position = 3) => ({
  runId,
  checkedAt,
  trackingKeywordId: "k1",
  position,
  checked: true,
});

async function render(cells: ReturnType<typeof cell>[]) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(RankTrackingHistoryMatrix, {
        cells,
        keywords: [{ trackingKeywordId: "k1", keyword: "plumber" }],
        onClearFilters: () => {},
      }),
    ),
  );
  return root;
}

it("lists the newest check first in the phone list", async () => {
  const root = await render([
    cell("r1", "2026-01-15 12:00:00"),
    cell("r2", "2026-02-15 12:00:00"),
  ]);
  const dates = [...document.querySelectorAll("dl dt")].map(
    (dt) => dt.textContent,
  );
  expect(dates, "newest check first").toEqual(["Feb 15", "Jan 15"]);
  await act(async () => root.unmount());
});

it("puts the newest check beside the keyword and compares each check with the one before it in time", async () => {
  // In time order: 10, then 5 (up 5), then 8 (down 3).
  const root = await render([
    cell("r1", "2026-01-01 12:00:00", 10),
    cell("r2", "2026-01-02 12:00:00", 5),
    cell("r3", "2026-01-03 12:00:00", 8),
  ]);
  const table = document.body.lastElementChild;
  const headers = [...(table?.querySelectorAll("thead th") ?? [])].map(
    (th) => th.textContent,
  );
  expect(headers, "matrix columns newest first").toEqual([
    "Keyword",
    "Jan 3",
    "Jan 2",
    "Jan 1",
  ]);
  const values = [...(table?.querySelectorAll("tbody td") ?? [])]
    .slice(1)
    .map((td) => td.textContent);
  expect(values, "change against the check before in time").toEqual([
    "8▼3",
    "5▲5",
    "10",
  ]);
  await act(async () => root.unmount());
});
