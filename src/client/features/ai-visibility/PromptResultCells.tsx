import { Fragment, type ReactNode } from "react";
import { cn } from "cn";
import { sort } from "remeda";
import {
  AI_ENGINE_LABELS,
  aiNoAnswerLabel,
  type AiEngine,
  type AiObservationRow,
} from "@/shared/ai-visibility";
import { summarizeAiBrands } from "@/shared/ai-visibility-results";
import { Skeleton } from "@/client/components/ui/skeleton";
import { TableCell } from "@/client/components/ui/table";
import { STACK } from "@/client/components/table/stacked";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { DomainFavicon } from "./DomainFavicon";
import { EngineIcon } from "./EngineIcon";
import { aiRate } from "./shared";

const MAX_SHOWN_COMPETITORS = 4;

function PromptRate({
  rows,
  kind,
  loading,
}: {
  rows: AiObservationRow[] | undefined;
  kind: "mentioned" | "cited";
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-4 w-10" />;
  const eligible =
    rows?.filter(
      (row) =>
        row.answerStatus === "answered" &&
        row.brands.some((brand) => brand.own),
    ) ?? [];
  const count = eligible.filter((row) =>
    row.brands.some((brand) => brand.own && brand[kind]),
  ).length;
  return (
    <span
      className="flex flex-col text-sm tabular-nums"
      title={
        rows
          ? `${count} of ${eligible.length} eligible answers`
          : "No results available"
      }
    >
      {aiRate(count, eligible.length)}
      {eligible.length > 0 && (
        <span className="text-xs text-muted-foreground">
          {count} of {eligible.length}
        </span>
      )}
    </span>
  );
}

/** The hover list behind the engine and competitor cells. */
function ResultList({
  items,
  more = 0,
}: {
  items: {
    key: string;
    icon: ReactNode;
    label: string;
    value: string;
  }[];
  /** How many items were left out of the list. */
  more?: number;
}) {
  return (
    <div className="flex min-w-48 flex-col gap-1.5 py-0.5">
      {items.map(({ key, icon, label, value }) => (
        <div key={key} className="flex items-center gap-2">
          {icon}
          <span className="flex-1 pr-2">{label}</span>
          <span className="tabular-nums opacity-80">{value}</span>
        </div>
      ))}
      {more > 0 && <span className="pl-6 opacity-80">+{more} more</span>}
    </div>
  );
}

function engineResult(engine: AiEngine, row: AiObservationRow | undefined) {
  if (!row) return "No result available";
  if (row.status === "failed") return "Failed";
  if (row.status === "pending") return "Running";
  if (row.answerStatus === "no_answer") return aiNoAnswerLabel(engine);
  if (row.answerStatus !== "answered") return "Answer unavailable";
  return row.brands.find((brand) => brand.own)?.mentioned
    ? "Mentioned"
    : "Not mentioned";
}

/** Each engine's logo, colored by its result, with one hover list for them all. */
function EngineResults({
  engines,
  rows,
}: {
  engines: AiEngine[];
  rows: AiObservationRow[] | undefined;
}) {
  const results = engines.map((engine) => ({
    engine,
    label: AI_ENGINE_LABELS[engine],
    result: engineResult(
      engine,
      rows?.find((row) => row.engine === engine),
    ),
  }));
  return (
    <Tooltip>
      <TooltipTrigger
        delay={100}
        aria-label={results
          .map(({ label, result }) => `${label}: ${result}`)
          .join(", ")}
        className="flex items-center gap-2.5"
      >
        {results.map(({ engine, result }) => (
          <EngineIcon
            key={engine}
            engine={engine}
            aria-hidden="true"
            className={cn(
              "size-4",
              result === "Mentioned"
                ? "text-success"
                : result === "Failed"
                  ? "text-destructive"
                  : "text-muted-foreground/60",
            )}
          />
        ))}
      </TooltipTrigger>
      <TooltipContent className="max-w-none">
        <ResultList
          items={results.map(({ engine, label, result }) => ({
            key: engine,
            icon: (
              <EngineIcon
                engine={engine}
                aria-hidden="true"
                className="size-4 shrink-0"
              />
            ),
            label,
            value: result,
          }))}
        />
      </TooltipContent>
    </Tooltip>
  );
}

/** Favicons of the competitors these answers name, with the same competitors' counts on hover. */
function CompetitorStack({
  rows,
  loading,
}: {
  rows: AiObservationRow[] | undefined;
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-7 w-20 rounded-full" />;
  // Most named first.
  const named = sort(
    summarizeAiBrands(rows ?? []).filter(
      (brand) => !brand.own && brand.mentions > 0,
    ),
    (a, b) => b.mentions - a.mentions,
  );
  if (!named.length)
    return <span className="text-sm text-muted-foreground">—</span>;
  const shown = named.slice(0, MAX_SHOWN_COMPETITORS);
  const more = named.length - shown.length;
  return (
    <Tooltip>
      <TooltipTrigger
        delay={100}
        aria-label={`Competitors named: ${named
          .map((brand) => brand.name)
          .join(", ")}`}
        className="flex items-center"
      >
        {shown.map((brand) => (
          <span
            key={brand.domain}
            className="-ml-1.5 flex size-7 items-center justify-center rounded-full border border-border bg-card first:ml-0"
          >
            <DomainFavicon domain={brand.domain} />
          </span>
        ))}
        {more > 0 && (
          <span className="-ml-1.5 flex size-7 items-center justify-center rounded-full border border-border bg-muted text-[11px] font-medium tabular-nums text-muted-foreground">
            +{more}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-none">
        <ResultList
          items={shown.map((brand) => ({
            key: brand.domain,
            icon: <DomainFavicon domain={brand.domain} />,
            label: brand.name,
            value: `${brand.mentions} of ${brand.answers}`,
          }))}
          more={more}
        />
      </TooltipContent>
    </Tooltip>
  );
}

/** Phones: a row's results as labelled pairs under its prompt or topic. */
export function StackedResults({
  engines = [],
  rows,
  loading,
}: {
  engines?: AiEngine[];
  rows: AiObservationRow[] | undefined;
  loading: boolean;
}) {
  return (
    <dl className={STACK.sm.list}>
      {engines.map((engine) => {
        const result = engineResult(
          engine,
          rows?.find((row) => row.engine === engine),
        );
        return (
          <Fragment key={engine}>
            <dt>{AI_ENGINE_LABELS[engine]}</dt>
            <dd
              className={cn(
                result === "Mentioned" && "text-success",
                result === "Failed" && "text-destructive",
              )}
            >
              {result}
            </dd>
          </Fragment>
        );
      })}
      {/* Favicons have no text baseline: when they show, the label sits level with their middle instead (a "—" keeps the baseline). */}
      <dt className="[&:has(+dd_[data-slot=tooltip-trigger])]:pt-1.5">
        Competitors named
      </dt>
      <dd className="has-data-[slot=tooltip-trigger]:self-start">
        <CompetitorStack rows={rows} loading={loading} />
      </dd>
      <dt>Brand mentions</dt>
      <dd>
        <PromptRate rows={rows} kind="mentioned" loading={loading} />
      </dd>
      <dt>Owned citations</dt>
      <dd>
        <PromptRate rows={rows} kind="cited" loading={loading} />
      </dd>
    </dl>
  );
}

/** Wide screens: a row's result cells; a topic row has no engine cell. */
export function WideResultCells({
  engines,
  rows,
  loading,
  className,
}: {
  engines?: AiEngine[];
  rows: AiObservationRow[] | undefined;
  loading: boolean;
  className?: string;
}) {
  const cell = cn(STACK.sm.column, className);
  return (
    <>
      {engines && (
        <TableCell className={cell}>
          <EngineResults engines={engines} rows={rows} />
        </TableCell>
      )}
      <TableCell className={cell}>
        <CompetitorStack rows={rows} loading={loading} />
      </TableCell>
      <TableCell className={cell}>
        <PromptRate rows={rows} kind="mentioned" loading={loading} />
      </TableCell>
      <TableCell className={cell}>
        <PromptRate rows={rows} kind="cited" loading={loading} />
      </TableCell>
    </>
  );
}
