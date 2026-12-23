import { Fragment, useMemo, useState } from "react";
import { CircleSlash } from "lucide-react";
import { sort } from "remeda";
import type { RankPositionMatrixCell } from "@/serverFunctions/rank-tracking";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { STACK } from "@/client/components/table/stacked";
import { TablePagination } from "@/client/components/table/TablePagination";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";

/**
 * "By date" view: keyword rows × recent check columns, each cell the position
 * on that date with its change vs the previous check. This is the pivoted
 * history table users want for client reporting ("look — we won 5 positions").
 */
export function RankTrackingHistoryMatrix({
  cells,
  keywords,
  onClearFilters,
}: {
  cells: RankPositionMatrixCell[];
  keywords: { trackingKeywordId: string; keyword: string }[];
  onClearFilters: () => void;
}) {
  const { runs, cellByKeyword } = useMemo(() => buildMatrix(cells), [cells]);
  const [page, setPage] = useState(1);

  // The History view is only offered once the matrix has loaded at least two
  // runs, so only filters can leave this empty.
  if (keywords.length === 0) {
    return (
      <EmptyState
        kind="filtered"
        title="No keywords match these filters"
        description="Change or clear the filters to see more keywords."
        action={
          <Button variant="outline" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  }

  return (
    // The results card already frames the table.
    <TableCard className="rounded-none border-0">
      <Table>
        <TableHeader>
          <TableRow>
            {/* Unconstrained keyword column absorbs the slack when only a few
                check columns exist, so sparse history doesn't stretch oddly.
                Phones show only this column, with each check stacked under the keyword. */}
            <TableHead className="sticky left-0 z-10 bg-card max-sm:pr-4 sm:w-full">
              Keyword
            </TableHead>
            {runs.map((r) => (
              // Tight padding: the change slot already spaces the columns, and
              // twelve dates must fit beside the keyword at 1440.
              <TableHead
                key={r.runId}
                className={`${STACK.sm.column} w-24 px-1 text-right`}
              >
                {formatDate(r.checkedAt)}
                {/* The cells' change slot, so the date ends where the numbers end. */}
                <span aria-hidden className="ml-1 inline-block w-7" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {keywords
            .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
            .map((kw) => {
              const byRun = cellByKeyword.get(kw.trackingKeywordId);
              const runCell = (i: number) => {
                // No cell at all means the keyword wasn't tracked yet.
                const cell = byRun?.get(runs[i].runId);
                return (
                  <MatrixCell
                    notChecked={cell?.checked === false}
                    position={cell?.position ?? null}
                    // The check before it in time: the next column, as runs are newest first.
                    previous={
                      i < runs.length - 1
                        ? (byRun?.get(runs[i + 1].runId)?.position ?? null)
                        : undefined
                    }
                  />
                );
              };
              return (
                <TableRow key={kw.trackingKeywordId}>
                  <TableCell className="sticky left-0 z-10 bg-card font-medium max-sm:pr-4">
                    {/* Wraps in full, never cut; long unbroken words break too. */}
                    <span className="block [overflow-wrap:anywhere] sm:min-w-60">
                      {kw.keyword}
                    </span>
                    {/* Phones: each check's position under the keyword, in column order. */}
                    <dl className={STACK.sm.list}>
                      {runs.map((r, i) => (
                        <Fragment key={r.runId}>
                          <dt>{formatDate(r.checkedAt)}</dt>
                          <dd>{runCell(i)}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </TableCell>
                  {runs.map((r, i) => (
                    <TableCell
                      key={r.runId}
                      className={`${STACK.sm.column} px-1 text-right`}
                    >
                      {runCell(i)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
        </TableBody>
      </Table>
      {keywords.length > PAGE_SIZE ? (
        <TablePagination
          page={page}
          pageSize={PAGE_SIZE}
          totalCount={keywords.length}
          onPageChange={setPage}
        />
      ) : null}
    </TableCard>
  );
}

/** A tracker holds thousands of keywords, too many rows to draw at once. */
const PAGE_SIZE = 100;

function NotCheckedCell() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // An icon fits the numeric column.
          <span
            aria-label="Not checked"
            className="inline-flex cursor-help align-middle text-muted-foreground"
          />
        }
      >
        <CircleSlash className="size-3.5" aria-hidden />
      </TooltipTrigger>
      <TooltipContent>No result from Google on this check.</TooltipContent>
    </Tooltip>
  );
}

function MatrixCell({
  notChecked,
  position,
  previous,
}: {
  notChecked: boolean;
  position: number | null;
  previous: number | null | undefined;
}) {
  // Only show a change arrow when both checks ranked (no subtracting through a
  // null, matching the rest of the rank-tracking UI).
  const change =
    position !== null && previous != null ? previous - position : null;
  return (
    <span className="inline-flex items-center justify-end gap-1 tabular-nums text-xs">
      {notChecked ? (
        <NotCheckedCell />
      ) : position === null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span>{position}</span>
      )}
      {/* Always there, so the numbers in a column line up. A fixed rem width,
          not ch, so it matches the header's slot whatever the font weight. */}
      <span className="w-7 text-left">
        {change != null && change > 0 && (
          <span className="text-success">▲{change}</span>
        )}
        {change != null && change < 0 && (
          <span className="text-destructive">▼{-change}</span>
        )}
      </span>
    </span>
  );
}

interface MatrixRun {
  runId: string;
  checkedAt: string;
}

/** Distinct completed runs in a matrix payload (= history columns). */
export function countMatrixRuns(cells: RankPositionMatrixCell[]): number {
  return new Set(cells.map((c) => c.runId)).size;
}

function buildMatrix(cells: RankPositionMatrixCell[]): {
  runs: MatrixRun[];
  cellByKeyword: Map<string, Map<string, RankPositionMatrixCell>>;
} {
  const runMap = new Map<string, string>(); // runId -> checkedAt
  const cellByKeyword = new Map<string, Map<string, RankPositionMatrixCell>>();
  for (const c of cells) {
    runMap.set(c.runId, c.checkedAt);
    let byRun = cellByKeyword.get(c.trackingKeywordId);
    if (!byRun) {
      byRun = new Map();
      cellByKeyword.set(c.trackingKeywordId, byRun);
    }
    byRun.set(c.runId, c);
  }
  const runs = sort(
    [...runMap.entries()].map(([runId, checkedAt]) => ({ runId, checkedAt })),
    // Newest first, right after the keyword: the latest check is in view before any scroll.
    (a, b) => b.checkedAt.localeCompare(a.checkedAt),
  );
  return { runs, cellByKeyword };
}

function formatDate(value: string): string {
  return parseDbTimestamp(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
