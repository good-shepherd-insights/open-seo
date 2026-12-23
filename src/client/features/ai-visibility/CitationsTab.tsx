import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { DataTableToolbar } from "@/client/components/table/DataTableToolbar";
import { STACK } from "@/client/components/table/stacked";
import { Button } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { getAiVisibilitySources } from "@/serverFunctions/ai-visibility";
import { formatCount } from "@/shared/format";
import {
  AI_ENGINE_LABELS,
  type AiEngine,
  type AiPrompt,
  type AiSourceRow,
  type AiTrackerState,
} from "@/shared/ai-visibility";
import { EngineLabel } from "./EngineLabel";
import { EngineFilter } from "./EngineFilter";
import { AiQueryError, aiVisibilityKey } from "./shared";

export function CitationsTab({
  projectId,
  state,
  runId,
  collecting,
}: {
  projectId: string;
  state: AiTrackerState;
  runId: string | undefined;
  collecting: boolean;
}) {
  const [groupBy, setGroupBy] = useState<"url" | "domain">("url");
  const [ownership, setOwnership] = useState<
    "all" | "own" | "competitor" | "other"
  >("all");
  const [selectedEngines, setSelectedEngines] = useState<AiEngine[] | null>(
    null,
  );
  const [cursor, setCursor] = useState<string | undefined>();
  const engines = selectedEngines ?? state.engines;
  const query = useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "sources",
      runId,
      groupBy,
      ownership,
      engines,
      cursor,
    ],
    queryFn: () =>
      getAiVisibilitySources({
        data: {
          projectId,
          runId,
          groupBy,
          branded: "all",
          ownership,
          engines,
          cursor,
        },
      }),
    enabled: Boolean(runId),
  });
  const reset = () => setCursor(undefined);
  return (
    <>
      {runId && (
        <DataTableToolbar>
          <SegmentedToggle
            showLabels
            items={[
              { value: "url", label: "Pages", icon: null },
              { value: "domain", label: "Domains", icon: null },
            ]}
            value={groupBy}
            onChange={(value) => {
              setGroupBy(value);
              reset();
            }}
          />
          <Select
            items={OWNERSHIP_ITEMS}
            value={ownership}
            onValueChange={(value) => {
              const item = OWNERSHIP_ITEMS.find(
                (option) => option.value === value,
              );
              if (item) setOwnership(item.value);
              reset();
            }}
          >
            <SelectTrigger size="sm" aria-label="Filter source ownership">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OWNERSHIP_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {state.engines.length > 1 && (
            <EngineFilter
              label="Filter sources by engine"
              engines={state.engines}
              value={engines}
              onChange={(next) => {
                setSelectedEngines(next);
                reset();
              }}
            />
          )}
        </DataTableToolbar>
      )}
      {!runId ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          Run{" "}
          <Link
            to="/p/$projectId/ai-visibility"
            params={{ projectId }}
            className="text-foreground underline underline-offset-4"
          >
            prompt tracking
          </Link>{" "}
          to see which pages AI answers cite.
        </p>
      ) : query.isPending ? (
        <SkeletonTableRows rows={6} columns={5} className="p-4" />
      ) : query.isError ? (
        <AiQueryError
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : !query.data.rows.length ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          {collecting
            ? "Collecting answers. Cited pages appear here as answers arrive."
            : "No citations match these filters."}
        </p>
      ) : (
        <SourcesTable
          projectId={projectId}
          prompts={state.prompts}
          rows={query.data.rows}
          groupBy={groupBy}
          engines={state.engines}
        />
      )}
      {(cursor || query.data?.nextCursor) && (
        <div className="flex justify-end gap-2 border-t p-3 border-border">
          <Button
            variant="ghost"
            size="sm"
            disabled={!cursor}
            onClick={() => setCursor(undefined)}
          >
            First page
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!query.data?.nextCursor}
            onClick={() => setCursor(query.data?.nextCursor ?? undefined)}
          >
            Next page <ArrowRight />
          </Button>
        </div>
      )}
    </>
  );
}

const OWNERSHIP_ITEMS = [
  { value: "all", label: "All ownership" },
  { value: "own", label: "Your domains" },
  { value: "competitor", label: "Competitor domains" },
  { value: "other", label: "Third-party domains" },
] as const;

// Below lg the counts stack under the cited page instead of a sideways scroll.
const WIDE = STACK.lg.column;

function OwnershipLabel({ row }: { row: AiSourceRow }) {
  return row.ownership === "own"
    ? "Your domain"
    : row.ownership === "competitor"
      ? "Competitor"
      : "Third party";
}

function EngineCounts({
  row,
  engines,
}: {
  row: AiSourceRow;
  engines: AiEngine[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {engines.map((tracked) => {
        const count = row.engines.find(
          (item) => item.engine === tracked,
        )?.answerCount;
        return (
          <span
            key={tracked}
            title={AI_ENGINE_LABELS[tracked]}
            className={`flex flex-wrap items-center gap-1 text-xs tabular-nums ${count ? "" : "text-muted-foreground/60"}`}
          >
            <EngineLabel engine={tracked} />
            {count == null ? "–" : formatCount(count)}
          </span>
        );
      })}
    </div>
  );
}

function SourcesTable({
  projectId,
  prompts,
  rows,
  groupBy,
  engines,
}: {
  projectId: string;
  prompts: AiPrompt[];
  rows: AiSourceRow[];
  groupBy: "url" | "domain";
  engines: AiEngine[];
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className={STACK.lg.inset}>
            {groupBy === "domain" ? "Domain" : "Cited page"}
          </TableHead>
          <TableHead className={WIDE}>Ownership</TableHead>
          <TableHead className={WIDE}>Answers</TableHead>
          <TableHead className={WIDE}>Prompts</TableHead>
          <TableHead className={WIDE}>Engines</TableHead>
          <TableHead className={WIDE} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <SourceRow
            key={row.key}
            projectId={projectId}
            prompts={prompts.filter((prompt) =>
              row.promptIds.includes(prompt.id),
            )}
            row={row}
            engines={engines}
            expanded={expanded === row.key}
            onExpand={() => setExpanded(expanded === row.key ? null : row.key)}
          />
        ))}
      </TableBody>
    </Table>
  );
}

function SourceRow({
  projectId,
  prompts,
  row,
  engines,
  expanded,
  onExpand,
}: {
  projectId: string;
  prompts: AiPrompt[];
  row: AiSourceRow;
  engines: AiEngine[];
  expanded: boolean;
  onExpand: () => void;
}) {
  // The click bubbles to the row, which does the toggling.
  const toggle = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-expanded={expanded}
      aria-label={`Show prompts that cited ${row.title || row.url || row.domain}`}
    >
      {expanded ? <ChevronDown /> : <ChevronRight />}
    </Button>
  );
  return (
    <>
      <TableRow
        className="cursor-pointer"
        onClick={(event) => {
          // Opening the cited page should not also toggle the row.
          if (!(event.target instanceof Element && event.target.closest("a")))
            onExpand();
        }}
      >
        <TableCell
          className={`max-w-lg whitespace-normal lg:min-w-60 ${STACK.lg.inset}`}
        >
          {/* Below lg the toggle sits beside the title and address, so no arrow column eats the width
              and the button's height does not push the address down. */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <SafeExternalLink
                url={row.url || `https://${row.domain}`}
                label={row.title || row.url || row.domain}
                className="flex items-start gap-1.5 text-sm text-foreground underline underline-offset-4 wrap-anywhere hover:decoration-2"
              />
              <p className="mt-1 text-xs text-muted-foreground wrap-anywhere">
                {row.domain}
              </p>
            </div>
            <span className="lg:hidden">{toggle}</span>
          </div>
          <dl className={STACK.lg.list}>
            <dt>Ownership</dt>
            <dd>
              <OwnershipLabel row={row} />
            </dd>
            <dt>Answers</dt>
            <dd className="tabular-nums">{formatCount(row.answerCount)}</dd>
            <dt>Prompts</dt>
            <dd className="tabular-nums">{formatCount(row.promptCount)}</dd>
            {/* self-start: the icons give the dd a low baseline, which drags the dt down. */}
            <dt className="self-start">Engines</dt>
            <dd className="self-start">
              <EngineCounts row={row} engines={engines} />
            </dd>
          </dl>
        </TableCell>
        <TableCell className={`whitespace-nowrap text-xs ${WIDE}`}>
          <OwnershipLabel row={row} />
        </TableCell>
        <TableCell className={WIDE}>{formatCount(row.answerCount)}</TableCell>
        <TableCell className={WIDE}>{formatCount(row.promptCount)}</TableCell>
        <TableCell className={WIDE}>
          <EngineCounts row={row} engines={engines} />
        </TableCell>
        <TableCell className={`w-10 ${WIDE}`}>{toggle}</TableCell>
      </TableRow>
      {expanded &&
        prompts.map((prompt) => (
          <TableRow key={prompt.id} className="bg-muted/30">
            {/* The link fills the cell so the whole row opens the prompt. */}
            <TableCell colSpan={6} className="p-0 whitespace-normal">
              <Link
                to="/p/$projectId/ai-visibility/prompts/$promptId"
                params={{ projectId, promptId: prompt.id }}
                className="block py-1.5 pr-4 pl-8 text-sm whitespace-pre-wrap"
                data-ph-mask
              >
                {prompt.text}
              </Link>
            </TableCell>
          </TableRow>
        ))}
    </>
  );
}
