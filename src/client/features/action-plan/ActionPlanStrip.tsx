import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Button } from "@/client/components/ui/button";
import { useAnalyzeWithSam } from "@/client/features/sam/SamInsight";
import { getSavedActionPlan } from "@/serverFunctions/actionPlan";
import { actionPlanDoneQueryOptions } from "./ActionPlanPage";

/** The first sentence of a step's why, without the plan's stress marks. */
function firstSentence(text: string) {
  const plain = text.replace(/\*\*/g, "");
  const end = plain.search(/[.!?](\s|$)/);
  return end === -1 ? plain : plain.slice(0, end + 1);
}

/**
 * The dashboard's strip once Getting Started is finished: how much of the
 * Action plan is done, the next step, and the way into the plan. Reads the
 * saved plan only; the plan page is where a plan is made.
 */
export function ActionPlanStrip({ projectId }: { projectId: string }) {
  const planQuery = useQuery({
    queryKey: ["actionPlan", projectId, "saved"],
    queryFn: () => getSavedActionPlan({ data: { projectId } }),
  });
  const doneQuery = useQuery(actionPlanDoneQueryOptions(projectId));
  const analyze = useAnalyzeWithSam("Your action plan");
  if (planQuery.isPending) return null;

  const plan = planQuery.data ?? null;
  const steps = plan?.steps ?? [];
  const done = new Set((doneQuery.data ?? []).map((row) => row.stepKey));
  const doneCount = steps.filter((step) => done.has(step.key)).length;
  const nextIndex = steps.findIndex((step) => !done.has(step.key));
  const next = nextIndex >= 0 ? steps[nextIndex] : null;

  return (
    <div className="space-y-3">
      <section
        aria-label="Your action plan"
        className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border border-border bg-card px-5 py-4"
      >
        <div className="flex min-w-[200px] flex-[0_1_240px] flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium">Your action plan</span>
            {plan ? (
              <span className="text-sm text-muted-foreground">
                {doneCount} of {steps.length} done
              </span>
            ) : null}
          </div>
          {steps.length ? (
            <div
              role="progressbar"
              aria-label="Action plan steps done"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={doneCount}
              className="flex gap-1"
            >
              {steps.map((step) => (
                <span
                  key={step.key}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    done.has(step.key) ? "bg-primary" : "bg-muted",
                  )}
                />
              ))}
            </div>
          ) : null}
        </div>
        <div className="min-w-0 flex-[1_1_320px]">
          {!plan ? (
            <>
              <div>Your plan is ready to make.</div>
              <div className="mt-0.5 text-sm text-muted-foreground">
                It puts the next steps for your site in order, from your Getting
                Started answers and the tools you ran.
              </div>
            </>
          ) : next ? (
            <>
              <div>
                <span className="text-muted-foreground">
                  Next, step {nextIndex + 1}:
                </span>{" "}
                {next.title}
              </div>
              <div className="mt-0.5 text-sm text-muted-foreground">
                {firstSentence(next.why)}
              </div>
            </>
          ) : (
            <div>
              {steps.length
                ? "Every step is done. Update the plan to see what comes next."
                : "Your plan has no steps yet. Run more tools, then update it."}
            </div>
          )}
        </div>
        <span className="ml-auto inline-flex items-center gap-4">
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <Link
                to="/p/$projectId/reports/action-plan"
                params={{ projectId }}
              />
            }
          >
            {plan ? "Open plan" : "Make my plan"}
          </Button>
          {plan ? analyze.button : null}
        </span>
      </section>
      {analyze.insight}
    </div>
  );
}
