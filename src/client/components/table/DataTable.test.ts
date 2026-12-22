// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import type { ColumnDef } from "@tanstack/react-table";
import { expect, it } from "vitest";
import { DataTable, useDataTable } from "./DataTable";
import { SortableHeader } from "./SortableHeader";

type Row = { name: string; score: number };
const ROWS: Row[] = [
  { name: "a", score: 1 },
  { name: "b", score: 2 },
];

function TestTable({
  scoreMeta,
}: {
  scoreMeta?: { hiddenWhenStacked: boolean };
}) {
  const columns: ColumnDef<Row>[] = [
    { accessorKey: "name", header: "Name" },
    {
      accessorKey: "score",
      header: ({ column }) => h(SortableHeader, { column, label: "Score" }),
      meta: scoreMeta,
    },
  ];
  const table = useDataTable({ data: ROWS, columns, withSorting: true });
  return h(DataTable<Row>, { table, empty: { title: "None" } });
}

async function render(scoreMeta?: { hiddenWhenStacked: boolean }) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => root.render(h(TestTable, { scoreMeta })));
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
