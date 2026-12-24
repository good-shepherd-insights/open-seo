import { Fragment } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import type { OnChangeFn, SortingState } from "@tanstack/react-table";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  DataTable,
  useDataTable,
  type DataTableFrameProps,
} from "@/client/components/table/DataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { HelpLabel } from "@/client/components/HelpLabel";
import { STACK } from "@/client/components/table/stacked";
import type { TopPageRow } from "./backlinksPageTypes";
import type { TopPagesSortField } from "@/types/schemas/backlinks";
import { formatNumber } from "./backlinksPageUtils";

const columnHelper = createColumnHelper<TopPageRow>();

// Each number is a table column and, below lg, a line under the address.
const metrics = [
  {
    id: "backlinks",
    label: "Backlinks",
    helpText: "Total backlinks pointing to this page.",
  },
  {
    id: "referringDomains",
    label: "Referring Domains",
    helpText: "Unique domains linking to this page.",
  },
  {
    id: "rank",
    label: "Rank",
    helpText: "Authority score for this target page.",
  },
  {
    id: "brokenBacklinks",
    label: "Broken Backlinks",
    helpText: "Backlinks pointing here that are currently broken.",
  },
] as const satisfies readonly {
  id: TopPagesSortField & keyof TopPageRow;
  label: string;
  helpText: string;
}[];

// Sorting reorders the saved rows (useBacklinksPageData); it never buys a new run.
const columns = [
  columnHelper.accessor("page", {
    id: "page",
    enableSorting: false,
    meta: { cellClassName: "lg:min-w-80" },
    header: () => (
      <HelpLabel
        label="Page"
        helpText="Page on the target site receiving backlinks."
      />
    ),
    cell: ({ getValue, row }) => {
      const page = getValue();
      return (
        <>
          {page ? (
            <SafeExternalLink
              url={page}
              label={page}
              className="inline-flex items-center gap-1 wrap-anywhere underline-offset-4 hover:underline"
            />
          ) : (
            "-"
          )}
          <dl className={STACK.lg.list}>
            {metrics.map((metric) => (
              <Fragment key={metric.id}>
                <dt>{metric.label}</dt>
                <dd className="tabular-nums">
                  {formatNumber(row.original[metric.id])}
                </dd>
              </Fragment>
            ))}
          </dl>
        </>
      );
    },
  }),
  ...metrics.map((metric) =>
    columnHelper.accessor((row) => row[metric.id], {
      id: metric.id,
      header: ({ column }) => (
        <SortableHeader
          column={column}
          label={metric.label}
          helpText={metric.helpText}
        />
      ),
      cell: ({ getValue }) => formatNumber(getValue()),
      sortDescFirst: true,
      meta: { hiddenWhenStacked: true },
    }),
  ),
];

export function TopPagesTable({
  rows,
  sorting,
  onSortingChange,
  ...frame
}: DataTableFrameProps & {
  rows: TopPageRow[];
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
}) {
  const table = useDataTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange,
    manualSorting: true,
  });

  return (
    <DataTable
      table={table}
      empty={{ title: "No top pages found for this target." }}
      stackAt="lg"
      {...frame}
    />
  );
}
