import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  Search,
  TrendingDown,
  TrendingUp,
  TrendingUpDown,
} from "lucide-react";
import { cn } from "cn";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  cardMetaClass,
  CardTable,
} from "@/client/features/dashboard/cardParts";
import { STACK } from "@/client/components/table/stacked";
import {
  changeClass,
  formatClickChange,
  formatCount,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  changesQueryOptions,
  type DetailSelection,
  type FilterInput,
} from "@/client/features/search-performance/searchPerformanceQueries";
import type { getSearchPerformanceChanges } from "@/serverFunctions/searchPerformance";
import type { SearchPerformanceTableDimension } from "@/types/schemas/search-performance";

type ChangeRow = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceChanges>>,
  { connected: true }
>["gained"][number];

/** A page URL without its scheme, which only pushes the path out of view. */
export function displayKey(key: string): string {
  return key.replace(/^https?:\/\//, "");
}

function ChangeTable({
  title,
  icon,
  rows,
  keyLabel,
  emptyText,
  showPosition,
  onSelect,
}: {
  title: string;
  icon: ReactNode;
  rows: ChangeRow[];
  keyLabel: string;
  emptyText: string;
  showPosition: boolean;
  onSelect: (key: string) => void;
}) {
  return (
    // min-w-0: a wide table scrolls in its own box instead of widening the
    // grid column past the card.
    <div className="min-w-0">
      <h3 className="mb-1 flex items-center gap-1.5 text-sm font-medium">
        {icon}
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <CardTable>
          <TableHeader>
            <TableRow>
              <TableHead>{keyLabel}</TableHead>
              {showPosition ? (
                <TableHead className={`${STACK.sm.column} text-right`}>
                  Position
                </TableHead>
              ) : null}
              <TableHead className={`${STACK.sm.column} text-right`}>
                Clicks
              </TableHead>
              <TableHead className={`${STACK.sm.column} text-right`}>
                Change
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const change = row.clicks - row.prevClicks;
              // One markup for the Position column and its phone entry.
              const position = (
                <>
                  {row.prevPosition === null
                    ? "—"
                    : formatPosition(row.prevPosition)}
                  <span aria-hidden className="px-1">
                    →
                  </span>
                  <span className="sr-only">to</span>
                  <span className="text-foreground">
                    {row.position === null ? "—" : formatPosition(row.position)}
                  </span>
                </>
              );
              return (
                <TableRow key={row.key}>
                  <TableCell className="w-full">
                    <button
                      type="button"
                      onClick={() => onSelect(row.key)}
                      className="block max-w-full rounded-sm text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      title={row.key}
                    >
                      {displayKey(row.key)}
                    </button>
                    {/* Phones: the numbers stack under the name instead of squeezing it. */}
                    <dl className={STACK.sm.list}>
                      {showPosition ? (
                        <>
                          <dt>Position</dt>
                          <dd className="text-muted-foreground tabular-nums">
                            {position}
                          </dd>
                        </>
                      ) : null}
                      <dt>Clicks</dt>
                      <dd className="tabular-nums">
                        {formatCount(row.clicks)}
                      </dd>
                      <dt>Change</dt>
                      <dd
                        className={cn("tabular-nums", changeClass(change > 0))}
                      >
                        {formatClickChange(change)}
                      </dd>
                    </dl>
                  </TableCell>
                  {showPosition ? (
                    <TableCell
                      className={`${STACK.sm.column} text-right whitespace-nowrap text-muted-foreground tabular-nums`}
                    >
                      {position}
                    </TableCell>
                  ) : null}
                  <TableCell
                    className={`${STACK.sm.column} text-right tabular-nums`}
                  >
                    {formatCount(row.clicks)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      STACK.sm.column,
                      "text-right tabular-nums",
                      changeClass(change > 0),
                    )}
                  >
                    {formatClickChange(change)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </CardTable>
      )}
    </div>
  );
}

/**
 * The queries or pages that gained and lost the most clicks against the
 * previous period. Discover and Google News have no queries or positions, so
 * there it lists pages only.
 */
export function BiggestChangesCard({
  projectId,
  filterInput,
  hasQueries,
  showPosition,
  comparedWith,
  onSelect,
}: {
  projectId: string;
  filterInput: FilterInput;
  hasQueries: boolean;
  showPosition: boolean;
  /** The previous period's dates, for the hover title. */
  comparedWith: string;
  onSelect: (selection: DetailSelection) => void;
}) {
  const [picked, setPicked] =
    useState<SearchPerformanceTableDimension>("query");
  const dimension = hasQueries ? picked : "page";
  const changesQuery = useQuery(
    changesQueryOptions(projectId, dimension, filterInput),
  );
  const noun = dimension === "query" ? "queries" : "pages";
  const keyLabel = dimension === "query" ? "Query" : "Page";

  return (
    <CardShell
      title="Biggest changes"
      sam="Biggest changes"
      icon={<TrendingUpDown className="size-5" />}
      titleInfo={
        <span className={cardMetaClass} title={comparedWith}>
          vs previous period
        </span>
      }
      action={
        hasQueries ? (
          <SegmentedToggle
            showLabels
            value={picked}
            onChange={setPicked}
            items={[
              {
                value: "query",
                label: "Queries",
                icon: <Search className="size-3.5" />,
              },
              {
                value: "page",
                label: "Pages",
                icon: <FileText className="size-3.5" />,
              },
            ]}
          />
        ) : null
      }
    >
      <QueryState
        query={changesQuery}
        errorFallback="Failed to load changes"
        loading={
          <div className="grid gap-x-14 gap-y-6 lg:grid-cols-2">
            <SkeletonTableRows rows={5} columns={3} />
            <SkeletonTableRows rows={5} columns={3} />
          </div>
        }
      >
        {(changes) =>
          // A dead grant: the page shows the connect card on its next load.
          !changes.connected ? null : (
            <div className="grid gap-x-14 gap-y-6 lg:grid-cols-2">
              <ChangeTable
                title="Gained clicks"
                icon={<TrendingUp className="size-4 text-success" />}
                rows={changes.gained}
                keyLabel={keyLabel}
                emptyText={`No ${noun} gained clicks.`}
                showPosition={showPosition}
                onSelect={(key) => onSelect({ dimension, key })}
              />
              <ChangeTable
                title="Lost clicks"
                icon={<TrendingDown className="size-4 text-destructive" />}
                rows={changes.lost}
                keyLabel={keyLabel}
                emptyText={`No ${noun} lost clicks.`}
                showPosition={showPosition}
                onSelect={(key) => onSelect({ dimension, key })}
              />
            </div>
          )
        }
      </QueryState>
    </CardShell>
  );
}
