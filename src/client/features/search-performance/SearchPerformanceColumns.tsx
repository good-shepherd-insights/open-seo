import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import type { MutableRefObject } from "react";
import { makeSelectionColumn } from "@/client/components/table/DataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import {
  STACK,
  STACKED_FULL,
  STACKED_SELECT,
} from "@/client/components/table/stacked";
import { safeHttpUrl } from "@/shared/safe-url";
import type { SelectionAnchor } from "@/client/components/table/tableSelection";
import type {
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "@/serverFunctions/searchPerformance";

export type Report = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceReport>>,
  { connected: true }
>;
export type SearchPerformanceTableRow = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceTable>>,
  { connected: true }
>["rows"][number];
type DimensionRow = SearchPerformanceTableRow;
type StrikingRow = Report["strikingDistance"][number];

const numberFormat = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  return numberFormat.format(Math.round(value));
}

export function formatCtr(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatPosition(value: number): string {
  return value.toFixed(1);
}

export function changeClass(improved: boolean): string {
  return improved ? "text-success" : "text-destructive";
}

/** A change in clicks with its sign, for example +137 or −21. */
export function formatClickChange(change: number): string {
  return `${change >= 0 ? "+" : "−"}${formatCount(Math.abs(change))}`;
}

// Numbers stack under the row's first column while the table stacks.
const wideRightAligned = {
  hiddenWhenStacked: true,
  headerClassName: "text-right",
  cellClassName: "text-right tabular-nums",
};

const dimensionHelper = createColumnHelper<DimensionRow>();

// Against the previous period; unknown when the row was outside that period's top rows.
function ClickChange({ row }: { row: DimensionRow }) {
  if (row.prevClicks === null)
    return <span className="text-muted-foreground">—</span>;
  const change = row.clicks - row.prevClicks;
  return (
    <span className={change === 0 ? undefined : changeClass(change > 0)}>
      {formatClickChange(change)}
    </span>
  );
}

export function buildDimensionColumns(
  keyLabel: string,
  showPosition: boolean,
): ColumnDef<DimensionRow>[] {
  const columns: ColumnDef<DimensionRow>[] = [
    dimensionHelper.accessor("key", {
      enableSorting: false,
      header: () => keyLabel,
      // A button, so the keyboard can open the row's details too. Its click
      // bubbles to the row, which is what opens them.
      cell: ({ getValue, row }) => (
        <>
          <button
            type="button"
            className="block max-w-xl cursor-pointer rounded-sm text-left [overflow-wrap:anywhere] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            title={getValue()}
          >
            {getValue()}
          </button>
          {/* Below md the values stack under the key instead of squeezing it beside five number columns. */}
          <dl className={STACK.md.list}>
            <dt>Clicks</dt>
            <dd className="tabular-nums">{formatCount(row.original.clicks)}</dd>
            <dt>Change</dt>
            <dd className="tabular-nums">
              <ClickChange row={row.original} />
            </dd>
            <dt>Impressions</dt>
            <dd className="tabular-nums">
              {formatCount(row.original.impressions)}
            </dd>
            <dt>CTR</dt>
            <dd className="tabular-nums">{formatCtr(row.original.ctr)}</dd>
            {showPosition && (
              <>
                <dt>Position</dt>
                <dd className="tabular-nums">
                  {formatPosition(row.original.position)}
                </dd>
              </>
            )}
          </dl>
        </>
      ),
      // While stacked only this column shows, so it takes the table's right inset.
      meta: { headerClassName: "max-md:pr-4", cellClassName: "max-md:pr-4" },
    }),
    dimensionHelper.accessor("clicks", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Clicks" align="right" />
      ),
      cell: ({ getValue }) => formatCount(getValue()),
      meta: wideRightAligned,
    }),
    // Against the previous period. Unknown when the row was outside that
    // period's top rows, so it sorts last.
    dimensionHelper.accessor(
      (row) =>
        row.prevClicks === null ? undefined : row.clicks - row.prevClicks,
      {
        id: "change",
        sortUndefined: "last",
        header: ({ column }) => (
          <SortableHeader column={column} label="Change" align="right" />
        ),
        cell: ({ row }) => <ClickChange row={row.original} />,
        meta: wideRightAligned,
      },
    ),
    dimensionHelper.accessor("impressions", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Impressions" align="right" />
      ),
      cell: ({ getValue }) => formatCount(getValue()),
      meta: wideRightAligned,
    }),
    dimensionHelper.accessor("ctr", {
      header: ({ column }) => (
        <SortableHeader column={column} label="CTR" align="right" />
      ),
      cell: ({ getValue }) => formatCtr(getValue()),
      meta: wideRightAligned,
    }),
  ];
  if (!showPosition) return columns;
  return [
    ...columns,
    dimensionHelper.accessor("position", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Position" align="right" />
      ),
      cell: ({ getValue }) => formatPosition(getValue()),
      meta: wideRightAligned,
    }),
  ];
}

const strikingHelper = createColumnHelper<StrikingRow>();

export function buildStrikingColumns(
  anchorRef: MutableRefObject<SelectionAnchor | null>,
): ColumnDef<StrikingRow>[] {
  return [
    { ...makeSelectionColumn<StrikingRow>(anchorRef), meta: STACKED_SELECT },
    strikingHelper.accessor("query", {
      enableSorting: false,
      header: () => "Query",
      cell: ({ getValue, row }) => (
        <>
          {/* The query shows in full at every width; long unbroken words break too. */}
          <span
            className="block max-w-xs [overflow-wrap:anywhere]"
            title={getValue()}
          >
            {getValue()}
          </span>
          {/* Phones: the values stack under the query instead of scrolling sideways. */}
          <dl className={STACK.sm.list}>
            <dt>Page</dt>
            <dd className={STACKED_FULL}>
              <a
                href={safeHttpUrl(row.original.page) ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline underline-offset-4 hover:decoration-2"
              >
                {row.original.page}
              </a>
            </dd>
            <dt>Impressions</dt>
            <dd className="tabular-nums">
              {formatCount(row.original.impressions)}
            </dd>
            <dt>Clicks</dt>
            <dd className="tabular-nums">{formatCount(row.original.clicks)}</dd>
            <dt>Position</dt>
            <dd className="tabular-nums">
              {formatPosition(row.original.position)}
            </dd>
          </dl>
        </>
      ),
      // Phones show only this column, so it takes the table's right inset.
      meta: { headerClassName: "max-sm:pr-4", cellClassName: "max-sm:pr-4" },
    }),
    strikingHelper.accessor("page", {
      enableSorting: false,
      header: () => "Page",
      meta: { hiddenWhenStacked: true },
      // GSC page keys are canonical http(s) URLs of the verified property;
      // the scheme check is defense-in-depth before rendering an href.
      cell: ({ getValue }) => (
        <a
          href={safeHttpUrl(getValue()) ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="block max-w-sm text-foreground underline underline-offset-4 [overflow-wrap:anywhere] hover:decoration-2"
          title={getValue()}
        >
          {getValue()}
        </a>
      ),
    }),
    strikingHelper.accessor("impressions", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Impressions" align="right" />
      ),
      cell: ({ getValue }) => formatCount(getValue()),
      meta: wideRightAligned,
    }),
    strikingHelper.accessor("clicks", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Clicks" align="right" />
      ),
      cell: ({ getValue }) => formatCount(getValue()),
      meta: wideRightAligned,
    }),
    strikingHelper.accessor("position", {
      header: ({ column }) => (
        <SortableHeader column={column} label="Position" align="right" />
      ),
      cell: ({ getValue }) => formatPosition(getValue()),
      meta: wideRightAligned,
    }),
  ];
}
