import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment } from "react";
import { cn } from "cn";
import { Circle } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { Skeleton } from "@/client/components/ui/skeleton";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { QueryError } from "@/client/components/QueryState";
import { STACK, STACKED_FULL } from "@/client/components/table/stacked";
import { TILE_STRIP, tileClass } from "@/client/components/tiles";
import { CardTable } from "@/client/features/dashboard/cardParts";
import { runAnalysis } from "@/serverFunctions/analyses";
import { keepTimeWithAmPm } from "@/shared/format";
import { PRODUCT_NAME } from "@/shared/branding";
import {
  ANALYSES,
  type AnalysisId,
  type AnalysisResult,
} from "@/shared/analyses";

const SOURCES = { gsc: "Search Console", ga4: "Google Analytics" };

const analysisQueryKey = (projectId: string, id: AnalysisId) => [
  "analysis",
  projectId,
  id,
];

/**
 * A ready-made analysis on the dashboard. Nothing is read until Read now;
 * the result is computed from saved history and kept in the query cache.
 */
export function AnalysisCard({
  projectId,
  analysisId,
  siteLabel,
}: {
  projectId: string;
  analysisId: AnalysisId;
  /** The connected Search Console property, for the meta line. */
  siteLabel: string | null;
}) {
  const def = ANALYSES[analysisId];
  const queryClient = useQueryClient();
  const queryKey = analysisQueryKey(projectId, analysisId);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      runAnalysis({ data: { projectId, analysisId }, signal }),
    enabled: false,
    staleTime: Infinity,
  });
  const reading = query.isFetching;
  const status = reading
    ? "Reading"
    : query.data
      ? `Read at ${keepTimeWithAmPm(new Date(query.dataUpdatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}`
      : "Not read yet";
  const sources = def.needs.map((need) => SOURCES[need]).join(" and ");

  return (
    <CardShell
      title={def.name}
      sam={def.name}
      meta={[sources, siteLabel, status].filter(Boolean).join(" · ")}
      action={
        reading ? (
          <Button
            variant="outline"
            onClick={() => void queryClient.cancelQueries({ queryKey })}
          >
            Cancel
          </Button>
        ) : query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            Read again
          </Button>
        ) : null
      }
    >
      {reading ? (
        <ReadingSkeleton sources={sources} />
      ) : query.isError ? (
        <QueryError
          error={query.error}
          fallback={`Couldn't read the saved ${sources} history`}
          onRetry={() => void query.refetch()}
          isRetrying={reading}
        />
      ) : query.data ? (
        <AnalysisResultView result={query.data} />
      ) : (
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <div className="min-w-0 flex-[2_1_26rem]">
            <p className="mb-2 text-sm">What it will check, {def.days}:</p>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {def.checks.map((check) => (
                <li
                  key={check.name}
                  className="flex items-start gap-2.5 border-t py-2"
                >
                  <Circle
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm">{check.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {check.how}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-2.5 rounded-3xl bg-muted p-4">
            <strong className="font-medium">Not read yet</strong>
            <span className="text-sm text-muted-foreground">
              Reads the {sources} history saved in {PRODUCT_NAME}. It takes a
              few seconds.
            </span>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Read now
            </Button>
            <span className="text-xs text-muted-foreground">
              Free. Nothing is read from Google and nothing changes there.
            </span>
          </div>
        </div>
      )}
    </CardShell>
  );
}

function ReadingSkeleton({ sources }: { sources: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm text-muted-foreground">
        Reading the saved {sources} history
      </p>
      <div aria-hidden className="flex flex-col gap-4">
        <Skeleton className="h-5 w-[min(35rem,90%)]" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

function AnalysisResultView({ result }: { result: AnalysisResult }) {
  if (result.status === "no_history")
    return (
      <EmptyState
        variant="plain"
        title="No saved history yet"
        description={result.message}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{result.period}</p>
      {result.tiles.length ? (
        <div className={TILE_STRIP}>
          {result.tiles.map((tile) => (
            <div key={tile.label} className={tileClass(result.tiles.length)}>
              <div className="text-[13px] text-muted-foreground">
                {tile.label}
              </div>
              <div className="mt-1 text-[2rem] leading-[2.3rem] font-bold tracking-[-0.02em] tabular-nums">
                {tile.value}
              </div>
              <div className="text-[13px] text-muted-foreground">
                {tile.detail}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <ul className="flex flex-col gap-2">
        {result.findings.map((finding) => (
          <li key={finding.text} className="text-sm">
            {finding.text}
            <span className="block text-xs text-muted-foreground">
              From: {finding.source}
            </span>
          </li>
        ))}
      </ul>
      {result.tables.map((table) => (
        <section key={table.title} aria-label={table.title}>
          <h3 className="mb-1 text-sm font-medium">{table.title}</h3>
          {table.rows.length ? (
            /* Below lg only the first cell shows: drop its right padding so the stack reaches the content edge. */
            <CardTable className="max-lg:[&_td:first-child]:pr-0">
              <TableHeader>
                <TableRow>
                  {table.columns.map((column, columnIndex) => (
                    <TableHead
                      key={column.header}
                      className={cn(
                        column.right && "text-right",
                        columnIndex > 0 && STACK.lg.column,
                      )}
                    >
                      {column.header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row, index) => (
                  <TableRow key={index}>
                    {row.map((cell, cellIndex) => (
                      <TableCell
                        key={cellIndex}
                        className={cn(
                          table.columns[cellIndex]?.right
                            ? "text-right tabular-nums"
                            : "[overflow-wrap:anywhere]",
                          cellIndex > 0 && STACK.lg.column,
                        )}
                      >
                        {cell}
                        {/* Up to six columns, with a page address and a
                            reason, don't fit below lg (1024px). */}
                        {cellIndex === 0 && row.length > 1 ? (
                          <dl className={STACK.lg.list}>
                            {table.columns.slice(1).map((column, i) => (
                              <Fragment key={column.header}>
                                {/* A wide value gets its own line under a
                                    full-width label; the rest sit beside theirs. */}
                                <dt
                                  className={
                                    column.wide ? "col-span-2" : undefined
                                  }
                                >
                                  {column.header}
                                </dt>
                                <dd
                                  className={
                                    column.wide
                                      ? STACKED_FULL
                                      : column.right
                                        ? "tabular-nums"
                                        : "[overflow-wrap:anywhere]"
                                  }
                                >
                                  {row[i + 1]}
                                </dd>
                              </Fragment>
                            ))}
                          </dl>
                        ) : null}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </CardTable>
          ) : (
            <p className="text-sm text-muted-foreground">{table.empty}</p>
          )}
        </section>
      ))}
      <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
        {result.limits.map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
    </div>
  );
}
