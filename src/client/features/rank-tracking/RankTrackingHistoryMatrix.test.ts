// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { RankTrackingHistoryMatrix } from "./RankTrackingHistoryMatrix";

const cell = (runId: string, checkedAt: string) => ({
  runId,
  checkedAt,
  trackingKeywordId: "k1",
  position: 3,
  checked: true,
});

it("lists the newest check first in the phone list", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(RankTrackingHistoryMatrix, {
        cells: [
          cell("r1", "2026-01-15 12:00:00"),
          cell("r2", "2026-02-15 12:00:00"),
        ],
        keywords: [{ trackingKeywordId: "k1", keyword: "plumber" }],
        onClearFilters: () => {},
      }),
    ),
  );
  const dates = [...document.querySelectorAll("dl dt")].map(
    (dt) => dt.textContent,
  );
  expect(dates, "newest check first").toEqual(["Feb 15", "Jan 15"]);
  await act(async () => root.unmount());
});
