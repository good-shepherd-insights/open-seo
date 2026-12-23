// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ReportTable } from "./ReportTable";

// The SAM button reaches the server functions; it plays no part here.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

it("gives phones the sort buttons the hidden header row holds", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const onSort = vi.fn();
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(ReportTable<{ path: string; score: number }, "score">, {
        columns: [
          { label: "Score", sort: "score", cell: (row) => [row.score] },
        ],
        rows: [{ path: "/", score: 90 }],
        rowKey: (row) => row.path,
        path: (row) => row.path,
        sub: () => "",
        sorting: { sort: "score", order: "desc" },
        onSort,
        onOpen: () => {},
      }),
    ),
  );
  const row = document.querySelector('[role="group"][aria-label="Sort"]');
  expect(row?.className.split(" "), "phone sort row classes").toContain(
    "md:hidden",
  );
  const button = row?.querySelector("button");
  expect(button?.getAttribute("aria-label"), "phone sort button").toBe(
    "Sort by Score, sorted descending",
  );
  expect(button?.getAttribute("aria-pressed"), "phone sort state").toBe("true");
  expect(button?.textContent, "sort arrow stays with its label").toBe(
    "Score\u00a0↓",
  );
  // The column sorts highest first now, so a press flips it.
  await act(async () => button?.click());
  expect(onSort, "phone sort press").toHaveBeenCalledWith({
    sort: "score",
    order: "asc",
  });
  await act(async () => root.unmount());
});
