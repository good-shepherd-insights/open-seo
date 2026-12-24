import { useMemo } from "react";
import {
  createColumnHelper,
  type ColumnDef,
  type RowSelectionState,
} from "@tanstack/react-table";
import type { ReactNode } from "react";
import { cn } from "cn";
import {
  DataTable,
  makeSelectionColumn,
  useDataTable,
  useSelectionAnchor,
} from "@/client/components/table/DataTable";
import {
  IntentBadge,
  type SortDir,
  type SortField,
} from "@/client/features/keywords/components";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { FIXED_LABELS, STACK } from "@/client/components/table/stacked";
import { Spinner } from "@/client/components/ui/spinner";
import { formatNumber } from "@/client/features/keywords/utils";
import type { KeywordResearchDisplayRow } from "@/client/features/keywords/groupSharedVolumeRows";
import type { KeywordResearchRow } from "@/types/keywords";
import { formatUsdCents } from "@/shared/billing";

type Props = {
  filteredRows: KeywordResearchDisplayRow[];
  overviewKeyword: KeywordResearchRow | null;
  selectedRows: Set<string>;
  setSelectedRows: (rows: Set<string>) => void;
  sortDir: SortDir;
  sortField: SortField;
  toggleSort: (field: SortField) => void;
  isFiltered: boolean;
  resetFilters: () => void;
  handleRowClick: (row: KeywordResearchRow) => void;
  /** The keyword whose SERP is loading, marked on its row. */
  serpLoadingKeyword: string | null;
  toolbar: ReactNode;
  footer: ReactNode;
};

const keywordColumnHelper = createColumnHelper<KeywordResearchDisplayRow>();
const decimal = (value: number | null) =>
  value == null ? "-" : value.toFixed(2);
const cpcText = (value: number | null) =>
  value == null ? "-" : formatUsdCents(value);

export function KeywordResearchTable({
  filteredRows,
  overviewKeyword,
  selectedRows,
  setSelectedRows,
  sortDir,
  sortField,
  toggleSort,
  isFiltered,
  resetFilters,
  handleRowClick,
  serpLoadingKeyword,
  toolbar,
  footer,
}: Props) {
  const selectAnchorRef = useSelectionAnchor();
  const rowSelection = useMemo<RowSelectionState>(
    () =>
      Object.fromEntries(
        [...selectedRows].map((keyword) => [keyword, true]),
      ) as RowSelectionState,
    [selectedRows],
  );
  const columns = useMemo<ColumnDef<KeywordResearchDisplayRow>[]>(() => {
    // The controller sorts the rows, so each header reads and sets its sort.
    const sortColumn = (field: SortField) => ({
      getIsSorted: () => (field === sortField ? sortDir : false),
      getToggleSortingHandler: () => () => toggleSort(field),
    });
    return [
      makeSelectionColumn<KeywordResearchDisplayRow>(selectAnchorRef),
      keywordColumnHelper.accessor("keyword", {
        header: () => (
          <SortableHeader
            column={sortColumn("keyword")}
            label="Keyword"
            className="min-w-48 md:min-w-0"
          />
        ),
        cell: ({ row }) => (
          <>
            <div
              className={`flex min-w-48 items-center gap-1.5 md:min-w-0 ${row.original.parentKeyword ? "pl-4" : ""}`}
            >
              <span
                className={`block min-w-0 wrap-anywhere ${row.original.parentKeyword ? "font-normal" : "font-medium"}`}
                title={
                  row.original.parentKeyword
                    ? `${row.original.keyword}: matching reported volume with ${row.original.parentKeyword}. Shared volumes may overlap.`
                    : undefined
                }
              >
                {row.original.keyword}
              </span>
              {row.original.keyword === serpLoadingKeyword ? (
                <Spinner
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-label="Loading SERP results"
                />
              ) : null}
            </div>
            {/* Below md the metrics stack under the keyword; a grouped keyword shares its parent's numbers. */}
            <dl
              className={cn(
                STACK.md.list,
                FIXED_LABELS,
                row.original.parentKeyword && "pl-4",
              )}
            >
              {row.original.parentKeyword ? null : (
                <>
                  <dt>Volume</dt>
                  <dd className="tabular-nums">
                    {formatNumber(row.original.searchVolume)}
                  </dd>
                  <dt>CPC</dt>
                  <dd className="tabular-nums">{cpcText(row.original.cpc)}</dd>
                  <dt>Comp.</dt>
                  <dd className="tabular-nums">
                    {decimal(row.original.competition)}
                  </dd>
                </>
              )}
              <dt>Score</dt>
              <dd>
                <ScoreBadge value={row.original.keywordDifficulty} />
              </dd>
              <dt>Intent</dt>
              <dd>
                <IntentBadge intent={row.original.intent} />
              </dd>
            </dl>
          </>
        ),
        // From md, the keyword column takes the free width and wraps, so
        // the metric columns stay in view.
        meta: {
          headerClassName: "min-w-48 md:w-full md:max-w-0 md:min-w-0",
          cellClassName: "min-w-48 md:w-full md:max-w-0 md:min-w-0",
        },
      }),
      keywordColumnHelper.accessor("searchVolume", {
        header: () => (
          <SortableHeader
            column={sortColumn("searchVolume")}
            label="Volume"
            align="right"
          />
        ),
        cell: ({ row, getValue }) =>
          row.original.parentKeyword ? null : formatNumber(getValue()),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: "text-right",
          cellClassName:
            "whitespace-nowrap text-right tabular-nums text-muted-foreground",
        },
      }),
      keywordColumnHelper.accessor("cpc", {
        header: () => (
          <SortableHeader
            column={sortColumn("cpc")}
            label="CPC"
            helpText="Cost per click in USD."
            align="right"
          />
        ),
        cell: ({ row, getValue }) =>
          row.original.parentKeyword ? null : cpcText(getValue()),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: "text-right",
          cellClassName:
            "whitespace-nowrap text-right tabular-nums text-muted-foreground",
        },
      }),
      keywordColumnHelper.accessor("competition", {
        header: () => (
          <SortableHeader
            column={sortColumn("competition")}
            label="Comp."
            helpText="Paid-search competition from Google Ads (0-1): higher means more advertisers bidding."
            align="right"
          />
        ),
        cell: ({ row, getValue }) =>
          row.original.parentKeyword ? null : decimal(getValue()),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: "text-right",
          cellClassName:
            "whitespace-nowrap text-right tabular-nums text-muted-foreground",
        },
      }),
      keywordColumnHelper.accessor("keywordDifficulty", {
        header: () => (
          <SortableHeader
            column={sortColumn("keywordDifficulty")}
            label="Score"
            helpText="Organic ranking difficulty (0-100): higher means harder to reach Google's top 10."
            align="right"
          />
        ),
        cell: ({ getValue }) => <ScoreBadge value={getValue()} />,
        meta: {
          hiddenWhenStacked: true,
          headerClassName: "text-right",
          cellClassName: "text-right",
        },
      }),
      keywordColumnHelper.accessor("intent", {
        header: "Intent",
        // Not sortable: kept out of the phone sort row.
        enableSorting: false,
        cell: ({ getValue }) => <IntentBadge intent={getValue()} />,
        meta: {
          hiddenWhenStacked: true,
          headerClassName: "text-center",
          cellClassName: "whitespace-nowrap text-center",
        },
      }),
    ];
  }, [selectAnchorRef, serpLoadingKeyword, sortDir, sortField, toggleSort]);
  const table = useDataTable({
    data: filteredRows,
    columns,
    state: { rowSelection },
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelection) : updater;
      setSelectedRows(
        new Set(
          Object.entries(next)
            .filter(([, selected]) => selected)
            .map(([keyword]) => keyword),
        ),
      );
    },
    getRowId: (row) => row.keyword,
    enableRowSelection: true,
  });

  return (
    <DataTable
      table={table}
      className="flex flex-1 flex-col"
      toolbar={toolbar}
      footer={footer}
      empty={{ title: "No keywords" }}
      stackAt="md"
      isFiltered={isFiltered}
      onClearFilters={resetFilters}
      onRowClick={(row) => handleRowClick(row.original)}
      activeRowId={overviewKeyword?.keyword}
    />
  );
}
