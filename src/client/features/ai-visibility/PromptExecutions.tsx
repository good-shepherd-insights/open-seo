import { Button } from "@/client/components/ui/button";
import { Badge } from "@/client/components/ui/badge";
import {
  aiNoAnswerLabel,
  aiObservationStatusLabel,
  type AiObservationRow,
  type AiRun,
} from "@/shared/ai-visibility";
import { EngineLabel } from "./EngineLabel";
import { aiDate, AiMatchBadge } from "./shared";

export interface PromptExecution {
  observation: AiObservationRow;
  run: Pick<AiRun, "id" | "createdAt" | "trigger">;
}

export function PromptExecutions({
  executions,
  selectedId,
  onSelect,
}: {
  executions: PromptExecution[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}) {
  return (
    <section
      aria-label="Executions"
      className="overflow-hidden rounded-[20px] border border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <h2 className="text-sm font-medium">Executions</h2>
        <span className="text-xs text-muted-foreground">
          {executions.length} in this period
        </span>
      </div>
      <div
        className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px_140px] gap-3 border-b border-border px-4 py-2 text-xs text-muted-foreground sm:grid"
        aria-hidden="true"
      >
        <span>Date</span>
        <span>Engine</span>
        <span>Brand mentioned</span>
        <span>Owned citation</span>
      </div>
      <ul
        className="max-h-64 overflow-y-auto sm:max-h-44"
        aria-label="Select an execution"
      >
        {executions.map(({ observation, run }) => {
          const own = observation.brands.find((brand) => brand.own);
          const answered = observation.answerStatus === "answered";
          const status =
            observation.status !== "completed"
              ? aiObservationStatusLabel(observation.status)
              : observation.answerStatus === "no_answer"
                ? aiNoAnswerLabel(observation.engine)
                : "Answer unavailable";
          return (
            <li
              key={observation.id}
              className="border-b border-border last:border-0"
            >
              <Button
                variant="ghost"
                aria-pressed={selectedId === observation.id}
                onClick={() => onSelect(observation.id)}
                className="grid h-auto w-full grid-cols-2 justify-items-start gap-x-3 gap-y-2 rounded-none px-4 py-2.5 text-left font-normal aria-pressed:bg-accent aria-pressed:ring-1 aria-pressed:ring-foreground/40 aria-pressed:ring-inset sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px_140px]"
              >
                {/* The date wraps like text but never splits the time from its AM/PM (the space before the last word,
                    after a digit, becomes a no-break space); the tag wraps under it, level with its left edge. */}
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 whitespace-normal text-xs text-muted-foreground">
                  {aiDate(observation.collectedAt ?? run.createdAt).replace(
                    /(\d) (?=\S+$)/,
                    "$1\u00a0",
                  )}
                  {run.trigger !== "manual" && (
                    <span>
                      {run.trigger === "baseline" ? "Baseline" : "Scheduled"}
                    </span>
                  )}
                </span>
                {/* A long engine name wraps inside its column; the 16px icon matches the first 16px line. */}
                <EngineLabel
                  engine={observation.engine}
                  className="items-start whitespace-normal text-xs"
                />
                {answered ? (
                  <>
                    <AiMatchBadge value={own?.mentioned ?? false} />
                    <AiMatchBadge
                      value={own?.cited ?? false}
                      positive="Cited"
                    />
                  </>
                ) : (
                  <Badge
                    variant={
                      observation.status === "failed"
                        ? "destructive"
                        : "secondary"
                    }
                    className="col-span-2"
                  >
                    {status}
                  </Badge>
                )}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
