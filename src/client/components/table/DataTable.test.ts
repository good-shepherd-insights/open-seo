// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "cn";
import { expect, it } from "vitest";
import { DataTable, useDataTable } from "./DataTable";
import { SortableHeader } from "./SortableHeader";
import { STACK } from "./stacked";

type Row = { name: string; score: number };
const ROWS: Row[] = [
  { name: "a", score: 1 },
  { name: "b", score: 2 },
];

function TestTable({
  scoreMeta,
  stackAt,
  isLoading,
  withSelect,
}: {
  scoreMeta?: { hiddenWhenStacked: boolean };
  stackAt?: "sm" | "md";
  isLoading?: boolean;
  withSelect?: boolean;
}) {
  const columns: ColumnDef<Row>[] = [
    ...(withSelect ? [{ id: "select", header: "", cell: () => null }] : []),
    { accessorKey: "name", header: "Name" },
    {
      accessorKey: "score",
      header: ({ column }) => h(SortableHeader, { column, label: "Score" }),
      meta: scoreMeta,
    },
  ];
  const table = useDataTable({ data: ROWS, columns, withSorting: true });
  return h(DataTable<Row>, {
    table,
    isLoading,
    empty: { title: "None" },
    stackAt,
  });
}

async function render(
  scoreMeta?: { hiddenWhenStacked: boolean },
  stackAt?: "sm" | "md",
  isLoading?: boolean,
  withSelect?: boolean,
) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(h(TestTable, { scoreMeta, stackAt, isLoading, withSelect })),
  );
  return root;
}

const firstNames = () =>
  [...document.querySelectorAll("tbody tr")].map(
    (row) => row.querySelector("td")?.textContent,
  );

it("gives a sortable column hidden on phones a sort button above the table", async () => {
  const root = await render({ hiddenWhenStacked: true });
  const sortRow = document.querySelector('[role="group"][aria-label="Sort"]');
  const button = sortRow?.querySelector("button");
  expect(button?.getAttribute("aria-label")).toBe("Sort by Score");
  expect(firstNames()).toEqual(["a", "b"]);
  // Numbers sort highest first.
  await act(async () => button?.click());
  expect(firstNames()).toEqual(["b", "a"]);
  await act(async () => root.unmount());
});

it("adds no sort row to a table that hides no columns", async () => {
  const root = await render();
  expect(document.querySelector('[aria-label="Sort"]')).toBeNull();
  await act(async () => root.unmount());
});

it("stacks below md when asked, hiding the column and showing the sort row up to md", async () => {
  const root = await render({ hiddenWhenStacked: true }, "md");
  const sortRow = document.querySelector('[role="group"][aria-label="Sort"]');
  expect(sortRow?.className).toContain("md:hidden");
  expect(sortRow?.className).not.toContain("sm:hidden");
  const scoreHead = [...document.querySelectorAll("thead th")].find((th) =>
    th.textContent?.includes("Score"),
  );
  expect(scoreHead?.className).toContain("hidden md:table-cell");
  await act(async () => root.unmount());
});

it("hides a loading row's cell in a column hidden on phones, as it hides the real cell", async () => {
  const root = await render({ hiddenWhenStacked: true }, undefined, true);
  const rows = [...document.querySelectorAll("tbody tr")];
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    const [name, score] = row.querySelectorAll("td");
    expect(name?.classList.contains("hidden")).toBe(false);
    expect(score?.classList.contains("hidden")).toBe(true);
    expect(score?.classList.contains("sm:table-cell")).toBe(true);
  }
  await act(async () => root.unmount());
});

it("keeps a loading row's checkbox cell at its loaded width, so the next column does not jump when rows arrive", async () => {
  const root = await render(undefined, undefined, true, true);
  const rows = [...document.querySelectorAll("tbody tr")];
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    const classes = [...(row.querySelector("td")?.classList ?? [])];
    expect(classes, "checkbox cell classes").toContain("pr-0");
    expect(classes, "checkbox cell classes").toContain("max-sm:w-px");
    expect(classes, "checkbox cell classes").not.toContain("w-px");
  }
  await act(async () => root.unmount());
});

it("puts a stacked row's checkbox on its first text line, at the table's own breakpoint", async () => {
  const root = await render({ hiddenWhenStacked: true }, "md", false, true);
  const cell = [...(document.querySelector("tbody td")?.classList ?? [])];
  expect(cell, "stacked checkbox cell").toContain("max-md:pt-2.5");
  expect(cell, "stacked checkbox cell").toContain("max-md:align-top");
  await act(async () => root.unmount());

  const loading = await render({ hiddenWhenStacked: true }, "md", true, true);
  const skeleton = [...(document.querySelector("tbody td")?.classList ?? [])];
  expect(skeleton, "loading checkbox cell").toContain("max-md:w-px");
  expect(skeleton, "loading checkbox cell").not.toContain("max-sm:w-px");
  await act(async () => loading.unmount());

  const flat = await render(undefined, undefined, false, true);
  const flatCell = [...(document.querySelector("tbody td")?.classList ?? [])];
  expect(flatCell, "checkbox cell of a table that never stacks").not.toContain(
    "max-sm:pt-2.5",
  );
  await act(async () => flat.unmount());
});

const shownCellClasses = () =>
  [...document.querySelectorAll("thead th, tbody td")]
    .filter((cell) => !cell.classList.contains("hidden"))
    .map((cell) => [...cell.classList]);

it("gives the last column still showing the table's right inset while stacked", async () => {
  const root = await render({ hiddenWhenStacked: true }, "md");
  for (const classes of shownCellClasses())
    expect(classes, "last showing cell").toContain("max-md:pr-4");
  await act(async () => root.unmount());

  const loading = await render({ hiddenWhenStacked: true }, "md", true);
  for (const classes of shownCellClasses())
    expect(classes, "last showing loading cell").toContain("max-md:pr-4");
  await act(async () => loading.unmount());

  const flat = await render();
  for (const classes of shownCellClasses())
    expect(classes, "cell of a table that never stacks").not.toContain(
      "max-sm:pr-4",
    );
  await act(async () => flat.unmount());
});

it("a list's own grid-cols replaces the stacked list's in cn", () => {
  const merged = cn(STACK.md.list, "grid-cols-[minmax(0,1fr)_auto]");
  expect(merged.match(/grid-cols-\S+/g)).toEqual([
    "grid-cols-[minmax(0,1fr)_auto]",
  ]);
});
