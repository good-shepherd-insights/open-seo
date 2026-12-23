// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { MetricRow, MetricsSkeleton } from "./DashboardMetrics";

it("draws the loading tiles like the loaded ones, one box per line at its height with a thinner bar inside", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        "div",
        null,
        h(MetricsSkeleton),
        h(MetricRow, {
          metrics: ["Clicks", "Impressions", "CTR", "Position"].map(
            (label) => ({ label, value: "1", change: 1 }),
          ),
        }),
      ),
    ),
  );
  const skeletonTile = document.querySelector("[aria-busy] > div > div");
  const loadedTile = document.querySelector("dl > div");
  expect(skeletonTile?.parentElement?.className, "skeleton strip classes").toBe(
    document.querySelector("dl")?.className,
  );
  expect(skeletonTile?.className, "skeleton tile classes").toBe(
    loadedTile?.className,
  );
  // Label (13px line), number (2.3rem line after mt-1), change (13px line),
  // each with a thinner bar centred in it.
  const lines = [...(skeletonTile?.children ?? [])];
  expect(
    lines.map((line) => line.className),
    "skeleton line classes",
  ).toEqual([
    "flex h-lh items-center text-[13px]",
    "mt-1 flex h-[2.3rem] items-center",
    "flex h-lh items-center text-[13px]",
  ]);
  expect(
    lines.map((line) =>
      line.firstElementChild?.className
        .split(" ")
        .filter((c) => c.startsWith("h-"))
        .join(" "),
    ),
    "skeleton bar classes",
  ).toEqual(["h-3", "h-7", "h-3"]);
  await act(async () => root.unmount());
});
