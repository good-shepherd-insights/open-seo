import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type Row,
  type Table as TanStackTable,
  type TableOptions,
} from "@tanstack/react-table";
import {
  Fragment,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { cn } from "cn";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Skeleton } from "@/client/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { STACK } from "./stacked";
import {
  applyShiftRangeSelection,
  type SelectionAnchor,
} from "./tableSelection";

type AppColumnMeta<TData> = {
  /** Hidden while the table stacks; the sort row then offers its sorting. */
  hiddenWhenStacked?: boolean;
  headerClassName?: string;
  cellClassName?: string | ((row: Row<TData>) => string | undefined);
};

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData, TValue> extends AppColumnMeta<TData> {
    readonly __valueType?: TValue;
  }
}

/** A column hidden while the table stacks gets the stack's hide class first. */
function stackClass(
  meta: { hiddenWhenStacked?: boolean } | undefined,
  className: string | undefined,
  stackAt: StackAt,
) {
  return meta?.hiddenWhenStacked
    ? cn(STACK[stackAt].column, className)
    : className;
}

/** Below this width the table stacks: sm (640px) unless its columns don't fit there. */
type StackAt = keyof typeof STACK;

type UseDataTableOptions<TData> = Omit<
  TableOptions<TData>,
  "getCoreRowModel"
> & {
  withSorting?: boolean;
  withExpanded?: boolean;
  withPagination?: boolean;
};

export function useDataTable<TData>(options: UseDataTableOptions<TData>) {
  const { withSorting, withExpanded, withPagination, ...tableOptions } =
    options;
  return useReactTable({
    ...tableOptions,
    getCoreRowModel: getCoreRowModel(),
    ...(withSorting ? { getSortedRowModel: getSortedRowModel() } : {}),
    ...(withExpanded ? { getExpandedRowModel: getExpandedRowModel() } : {}),
    ...(withPagination
      ? { getPaginationRowModel: getPaginationRowModel() }
      : {}),
  });
}

export function useSelectionAnchor(): MutableRefObject<SelectionAnchor | null> {
  return useRef<SelectionAnchor | null>(null);
}

export function makeSelectionColumn<TData>(
  anchorRef: MutableRefObject<SelectionAnchor | null>,
  /** Names each row checkbox for screen readers. */
  rowLabel: (row: Row<TData>) => string = () => "Select row",
): ColumnDef<TData> {
  return {
    id: "select",
    size: 32,
    enableSorting: false,
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllRowsSelected()}
        // Some-selected also counts rows that can't be selected.
        indeterminate={
          table.getIsSomeRowsSelected() && !table.getIsAllRowsSelected()
        }
        disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
        onCheckedChange={(checked) => table.toggleAllRowsSelected(checked)}
        aria-label="Select all rows"
      />
    ),
    cell: ({ row, table }) => (
      <SelectionCheckbox
        row={row}
        table={table}
        anchorRef={anchorRef}
        label={rowLabel(row)}
      />
    ),
  };
}

function SelectionCheckbox<TData>({
  row,
  table,
  anchorRef,
  label,
}: {
  row: Row<TData>;
  table: TanStackTable<TData>;
  anchorRef: MutableRefObject<SelectionAnchor | null>;
  label: string;
}) {
  return (
    <Checkbox
      checked={row.getIsSelected()}
      disabled={!row.getCanSelect()}
      aria-label={label}
      // The checkbox is a span, so a shift+click would also select page text.
      onMouseDown={(event) => {
        if (event.shiftKey) event.preventDefault();
      }}
      onClick={(event) => {
        event.stopPropagation();
        // A shift+click selects the range, so the checkbox must not toggle.
        if (applyShiftRangeSelection(event, row, table, anchorRef)) {
          event.preventBaseUIHandler();
        }
      }}
      onCheckedChange={(checked) => row.toggleSelected(checked)}
    />
  );
}

/** The frame around the rows, for table components that pass it through. */
export type DataTableFrameProps = {
  /** The first load: shows skeleton rows under the real headers. */
  isLoading?: boolean;
  /**
   * A later load, for example after a sort or page change. The current rows
   * stay on screen, dimmed, until the new rows arrive.
   */
  isRefreshing?: boolean;
  /** True when filters are active. An empty table then offers `onClearFilters`. */
  isFiltered?: boolean;
  onClearFilters?: () => void;
  /**
   * A load failure, for example a `QueryError`. It shows above the rows. With
   * no rows it replaces the table, so a failed load never reads as empty.
   */
  error?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  /** Layout classes for the card, for example to fill a column. */
  className?: string;
};

/**
 * Phones hide the wide columns, and their sort buttons with them, so the same
 * header buttons wrap in a row above the stacked rows. Nothing shows when no
 * sortable column is hidden.
 */
function StackedSortRow<TData>({
  table,
  stackAt,
}: {
  table: TanStackTable<TData>;
  stackAt: StackAt;
}) {
  const headers = table
    .getFlatHeaders()
    .filter(
      (header) =>
        header.column.getCanSort() &&
        header.column.columnDef.meta?.hiddenWhenStacked,
    );
  if (headers.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Sort"
      className={`flex flex-wrap items-center gap-x-5 px-4 text-xs font-medium text-muted-foreground ${STACK[stackAt].sortRow} [&_.w-full]:w-auto [&_button]:min-h-11`}
    >
      {headers.map((header) => (
        <span key={header.id}>
          {flexRender(header.column.columnDef.header, header.getContext())}
        </span>
      ))}
    </div>
  );
}

/**
 * The table body of a data table: sortable headers, skeleton rows while the
 * first page loads, and an empty state that says whether filters hide rows.
 *
 * The page owns sorting, pagination, filters and selection. It passes that
 * state to `useDataTable` and to `TablePagination`, usually from its search
 * params. Put the toolbar and the pagination footer in `toolbar` and `footer`.
 */
export function DataTable<TData>({
  table,
  isLoading = false,
  isRefreshing = false,
  empty,
  isFiltered = false,
  onClearFilters,
  error,
  toolbar,
  footer,
  className,
  onRowClick,
  activeRowId,
  scrollClassName,
  renderExpandedRow,
  stackAt = "sm",
}: DataTableFrameProps & {
  table: TanStackTable<TData>;
  /** Shown when there are no rows and no filters. */
  empty: Pick<
    ComponentProps<typeof EmptyState>,
    "kind" | "title" | "description" | "action"
  >;
  /** Makes each row clickable, for example to open its details beside the table. */
  onRowClick?: (
    row: Row<TData>,
    event: MouseEvent<HTMLTableRowElement>,
  ) => void;
  /** Highlights the row whose details are open. */
  activeRowId?: string;
  /** Caps the table height, for example `max-h-96`. The header stays in view while the rows scroll. */
  scrollClassName?: string;
  /** Details shown in a full-width row under an expanded row. */
  renderExpandedRow?: (row: Row<TData>) => ReactNode;
  /** Where columns with meta.hiddenWhenStacked hide and the sort row shows. */
  stackAt?: StackAt;
}) {
  const columns = table.getVisibleLeafColumns();
  const rows = table.getRowModel().rows;
  // A stacking table puts its checkbox on the first text line and gives the
  // last column still showing the right inset (STACK select and inset).
  const stacks = columns.some((c) => c.columnDef.meta?.hiddenWhenStacked);
  const lastShown = stacks
    ? columns.filter((c) => !c.columnDef.meta?.hiddenWhenStacked).at(-1)?.id
    : undefined;
  const inset = (id: string) => id === lastShown && STACK[stackAt].inset;

  return (
    <TableCard className={className}>
      {toolbar}
      <StackedSortRow table={table} stackAt={stackAt} />
      {error ? <div className="p-4">{error}</div> : null}
      {error && !isLoading && rows.length === 0 ? null : (
        <Table
          containerClassName={cn("@container", scrollClassName)}
          aria-busy={isLoading || isRefreshing || undefined}
        >
          <TableHeader
            className={
              scrollClassName ? "sticky top-0 z-10 bg-card" : undefined
            }
          >
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={stackClass(
                      header.column.columnDef.meta,
                      cn(
                        inset(header.column.id),
                        header.column.columnDef.meta?.headerClassName,
                      ),
                      stackAt,
                    )}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody
            className={cn("transition-opacity", isRefreshing && "opacity-50")}
          >
            {isLoading ? (
              Array.from({ length: 8 }, (_, index) => (
                <TableRow key={index} aria-hidden>
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      // The checkbox column keeps its loaded width (the loaded cell
                      // drops its right padding beside a checkbox; below the stack
                      // width it also takes no spare width), so the next column
                      // starts where it will when rows arrive.
                      className={stackClass(
                        column.columnDef.meta,
                        cn(
                          inset(column.id),
                          column.id === "select" &&
                            `pr-0 ${STACK[stackAt].loadingSelect}`,
                        ),
                        stackAt,
                      )}
                    >
                      <Skeleton
                        className={
                          column.id === "select" ? "size-4" : "h-4 w-full"
                        }
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length}>
                  {/* Stays in view at the box's width when wide columns scroll sideways; 2rem is the cell's padding. */}
                  <div className="sticky left-4 w-[calc(100cqw-2rem)]">
                    {isFiltered ? (
                      <EmptyState
                        kind="filtered"
                        variant="plain"
                        title="No rows match these filters"
                        description="Change or clear the filters to see more rows."
                        action={
                          onClearFilters ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={onClearFilters}
                            >
                              Clear filters
                            </Button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <EmptyState variant="plain" {...empty} />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <Fragment key={row.id}>
                  <TableRow
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    data-active={row.id === activeRowId ? "" : undefined}
                    aria-current={row.id === activeRowId ? "true" : undefined}
                    className={
                      onRowClick
                        ? "cursor-pointer data-active:bg-accent"
                        : undefined
                    }
                    onClick={
                      onRowClick ? (event) => onRowClick(row, event) : undefined
                    }
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta?.cellClassName;
                      return (
                        <TableCell
                          key={cell.id}
                          className={stackClass(
                            cell.column.columnDef.meta,
                            cn(
                              inset(cell.column.id),
                              stacks &&
                                cell.column.id === "select" &&
                                STACK[stackAt].select,
                              typeof meta === "function" ? meta(row) : meta,
                            ),
                            stackAt,
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                  {renderExpandedRow && row.getIsExpanded() ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={columns.length}>
                        {renderExpandedRow(row)}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))
            )}
          </TableBody>
        </Table>
      )}
      {footer}
    </TableCard>
  );
}
