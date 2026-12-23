import { Fragment, useMemo, useState } from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { sort } from "remeda";
import { Button } from "@/client/components/ui/button";
import { Badge } from "@/client/components/ui/badge";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { STACK } from "@/client/components/table/stacked";
import { cn } from "cn";
import { RANK_TRACKING_HEADER_CLASS } from "@/client/features/rank-tracking/RankTrackingColumns";
import { isLocalScanActive, LocalScanStatus } from "@/shared/local-seo";
import type { getLocalTracker } from "@/serverFunctions/local-seo";
import { formatRunTime } from "@/client/lib/db-timestamp";

type TrackerData = Awaited<ReturnType<typeof getLocalTracker>>;
type KeywordRow = TrackerData["keywords"][number] & {
  latest: TrackerData["scans"][number] | undefined;
};

const NO_SORTING: SortingState = [];

const averageRankText = (row: KeywordRow) =>
  row.latest?.summary?.averageRank?.toFixed(1) ?? "—";
const top3Text = (row: KeywordRow) =>
  row.latest?.summary?.top3Percent == null
    ? "—"
    : `${row.latest.summary.top3Percent}%`;
const pointsFoundText = (row: KeywordRow) =>
  row.latest?.summary
    ? `${row.latest.summary.found}/${row.latest.summary.completed}`
    : "—";
// Phones show the keyword column only, with these values stacked under the
// keyword (like the Results list); wider screens show the columns.
const NUMBER_HEADER = "text-right";
const NUMBER_CELL = "text-right text-xs tabular-nums";

/** A keyword's newest scan with results, or its newest scan. */
export function latestKeywordScan(
  scans: TrackerData["scans"],
  keywordId: string,
) {
  const keywordScans = scans.filter((scan) => scan.keywordId === keywordId);
  return (
    keywordScans.find((scan) => (scan.summary?.completed ?? 0) > 0) ??
    keywordScans[0]
  );
}

export function LocalKeywordsTable({
  data,
  history,
  selectedKeywordId,
  selectedScanId,
  onSelect,
  onManage,
}: {
  data: TrackerData;
  history: boolean;
  selectedKeywordId?: string;
  selectedScanId?: string;
  onSelect: (keywordId: string, scanId?: string) => void;
  onManage: () => void;
}) {
  const { keywords, scans, checks } = data;
  const [sorting, setSorting] = useState<SortingState>([
    { id: "keyword", desc: false },
  ]);
  const rows = useMemo(
    () =>
      keywords.map((keyword) => ({
        ...keyword,
        latest: latestKeywordScan(scans, keyword.id),
      })),
    [keywords, scans],
  );
  const columns = useMemo<ColumnDef<KeywordRow>[]>(() => {
    const keywordButton = (id: string, keyword: string) => (
      <button
        type="button"
        className="text-left font-medium wrap-anywhere decoration-dotted underline-offset-2 hover:underline"
        aria-pressed={id === selectedKeywordId}
        title="View ranking map"
        onClick={(event) => {
          event.stopPropagation();
          onSelect(id);
        }}
      >
        {keyword}
      </button>
    );
    const doneChecks = sort(
      checks.filter((check) => !isLocalScanActive(check.status)),
      // Newest first, right after the keyword: the latest check is in view before any scroll.
      (a, b) => b.createdAt.localeCompare(a.createdAt),
    );
    const checkLabel = (createdAt: string) =>
      new Date(createdAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    // One check's average rank for a keyword: a column on wide screens, a stacked line on phones.
    const scanCell = (row: KeywordRow, check: (typeof checks)[number]) => {
      const scan = scans.find(
        (candidate) =>
          candidate.checkId === check.id && candidate.keywordId === row.id,
      );
      if (!scan) return <span className="text-muted-foreground">—</span>;
      return (
        <button
          type="button"
          className="tabular-nums text-xs decoration-dotted underline-offset-2 hover:underline aria-pressed:underline aria-pressed:decoration-solid aria-pressed:decoration-2"
          aria-pressed={scan.id === selectedScanId}
          title={`View map for ${row.keyword}, ${formatRunTime(check.createdAt)}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(row.id, scan.id);
          }}
        >
          {scan.status === LocalScanStatus.Failed ? (
            <Badge variant="destructive">Failed</Badge>
          ) : (
            (scan.summary?.averageRank?.toFixed(1) ?? "—")
          )}
        </button>
      );
    };
    const keywordColumn: ColumnDef<KeywordRow> = {
      id: "keyword",
      accessorKey: "keyword",
      header: ({ column }) =>
        history ? (
          "Keyword"
        ) : (
          <SortableHeader
            column={column}
            label="Keyword"
            className={RANK_TRACKING_HEADER_CLASS}
          />
        ),
      meta: {
        headerClassName: "w-1/3 min-w-40 sm:min-w-48",
        cellClassName: "font-medium",
      },
      cell: ({ row }) => keywordButton(row.original.id, row.original.keyword),
    };
    const latestKeywordColumn: ColumnDef<KeywordRow> = {
      ...keywordColumn,
      cell: (context) => (
        <>
          {keywordButton(context.row.original.id, context.row.original.keyword)}
          {/* Not STACK.md.list: its 6rem label column, row gap and baseline alignment would change this list's layout. */}
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-xs font-normal text-muted-foreground md:hidden">
            <dt>Avg. rank</dt>
            <dd className="tabular-nums">
              {averageRankText(context.row.original)}
            </dd>
            <dt>Top-3 coverage</dt>
            <dd className="tabular-nums">{top3Text(context.row.original)}</dd>
            <dt>Points found</dt>
            <dd className="tabular-nums">
              {pointsFoundText(context.row.original)}
            </dd>
            <dt>Last checked</dt>
            <dd>
              <LastChecked scan={context.row.original.latest} />
            </dd>
          </dl>
        </>
      ),
    };
    if (history)
      return [
        {
          ...keywordColumn,
          // Phones show only this column: each check's average rank stacks under the keyword, in column order.
          meta: {
            headerClassName: "w-1/3 min-w-40 max-sm:pr-4 sm:min-w-48",
            cellClassName: "font-medium max-sm:pr-4",
          },
          cell: ({ row }) => (
            <>
              {keywordButton(row.original.id, row.original.keyword)}
              {/* Labels size to their text and stay on one line: a check's date and time is wider than the shared 6rem label column. */}
              <dl
                className={cn(
                  STACK.sm.list,
                  "grid-cols-[auto_1fr] whitespace-nowrap",
                )}
              >
                {doneChecks.map((check) => (
                  <Fragment key={check.id}>
                    <dt>{checkLabel(check.createdAt)}</dt>
                    <dd>{scanCell(row.original, check)}</dd>
                  </Fragment>
                ))}
              </dl>
            </>
          ),
        },
        ...doneChecks.map(
          (check): ColumnDef<KeywordRow> => ({
            id: check.id,
            header: () => (
              <span title={formatRunTime(check.createdAt)}>
                {checkLabel(check.createdAt)}
              </span>
            ),
            meta: {
              hiddenWhenStacked: true,
              headerClassName: "text-right",
              cellClassName: "text-right",
            },
            cell: ({ row }) => scanCell(row.original, check),
          }),
        ),
      ];
    return [
      latestKeywordColumn,
      {
        id: "averageRank",
        accessorFn: (row) => row.latest?.summary?.averageRank ?? undefined,
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="Avg. rank"
            className={RANK_TRACKING_HEADER_CLASS}
            align="right"
          />
        ),
        cell: ({ row }) => averageRankText(row.original),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: NUMBER_HEADER,
          cellClassName: NUMBER_CELL,
        },
        sortUndefined: "last",
      },
      {
        id: "top3Percent",
        accessorFn: (row) => row.latest?.summary?.top3Percent ?? undefined,
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="Top-3 coverage"
            className={RANK_TRACKING_HEADER_CLASS}
            align="right"
          />
        ),
        cell: ({ row }) => top3Text(row.original),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: NUMBER_HEADER,
          cellClassName: NUMBER_CELL,
        },
        sortUndefined: "last",
      },
      {
        id: "pointsFound",
        accessorFn: (row) => row.latest?.summary?.found,
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="Points found"
            className={RANK_TRACKING_HEADER_CLASS}
            align="right"
          />
        ),
        cell: ({ row }) => pointsFoundText(row.original),
        meta: {
          hiddenWhenStacked: true,
          headerClassName: NUMBER_HEADER,
          cellClassName: NUMBER_CELL,
        },
        sortUndefined: "last",
      },
      {
        id: "lastChecked",
        accessorFn: (row) => row.latest?.createdAt,
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="Last checked"
            className={RANK_TRACKING_HEADER_CLASS}
          />
        ),
        cell: ({ row }) => <LastChecked scan={row.original.latest} />,
        meta: {
          hiddenWhenStacked: true,
          cellClassName: "text-xs text-muted-foreground",
        },
        sortUndefined: "last",
      },
    ];
  }, [history, checks, scans, onSelect, selectedKeywordId, selectedScanId]);
  const table = useDataTable({
    data: rows,
    columns,
    state: { sorting: history ? NO_SORTING : sorting },
    onSortingChange: setSorting,
    withSorting: true,
    enableSortingRemoval: false,
    getRowId: (row) => row.id,
  });
  return (
    <DataTable
      table={table}
      // The tracker card already frames the table.
      className="rounded-none border-0"
      // The latest values need more width than the history checks.
      stackAt={history ? "sm" : "md"}
      activeRowId={selectedKeywordId}
      onRowClick={(row) => onSelect(row.id)}
      empty={{
        title: "Add keywords to start tracking",
        description:
          "Enter the searches customers use to find this business. Then check its rankings across the map.",
        action: (
          <Button variant="outline" size="sm" onClick={onManage}>
            Add keywords
          </Button>
        ),
      }}
    />
  );
}

function LastChecked({ scan }: { scan: KeywordRow["latest"] }) {
  if (!scan) return <Badge variant="secondary">Not checked</Badge>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {formatRunTime(scan.createdAt)}
      {scan.status !== LocalScanStatus.Completed && (
        <Badge
          variant={
            scan.status === LocalScanStatus.Failed ? "destructive" : "secondary"
          }
        >
          {scan.status === LocalScanStatus.Running ? "Checking" : scan.status}
        </Badge>
      )}
    </span>
  );
}
