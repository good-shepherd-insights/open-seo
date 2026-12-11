import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { QueryError } from "@/client/components/QueryState";
import { Button } from "@/client/components/ui/button";
import { Skeleton } from "@/client/components/ui/skeleton";
import {
  getDashboardActivation,
  saveDashboardSetupProgress,
} from "@/serverFunctions/dashboard";
import type { DashboardSetupStepId } from "@/types/schemas/dashboard";
import { fillsLine, SETUP_CARDS, SETUP_STEPS } from "./setupSteps";
import { stepContent } from "./StepPanels";
import { dashboardSetupKey, useSetupProgress } from "./useSetupProgress";

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * One page: the steps on the left, the current one on the right. Each step
 * fills dashboard cards; the person comes back to the step they left.
 */
export function GetStartedPage({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const progress = useSetupProgress(projectId);
  const activationQuery = useQuery({
    queryKey: ["dashboardActivation", projectId],
    queryFn: () => getDashboardActivation({ data: { projectId } }),
  });
  const [picked, setPicked] = useState<DashboardSetupStepId>();
  const save = useMutation({
    mutationFn: (input: {
      step: DashboardSetupStepId;
      skipped?: DashboardSetupStepId;
    }) => saveDashboardSetupProgress({ data: { projectId, ...input } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: dashboardSetupKey(projectId) }),
  });

  const { setup, answers, isDone } = progress;
  const failed = progress.setupQuery.isError
    ? progress.setupQuery
    : activationQuery.isError
      ? activationQuery
      : null;
  if (failed && (!setup || !activationQuery.data))
    return (
      <div className="px-4 py-4 md:px-6 md:py-6">
        <QueryError
          error={failed.error}
          fallback="Failed to load Get started"
          onRetry={() => void failed.refetch()}
          isRetrying={failed.isFetching}
        />
      </div>
    );
  if (answers.failed)
    return (
      <div className="px-4 py-4 md:px-6 md:py-6">
        <QueryError
          error={answers.error}
          fallback="Failed to load your project details"
          onRetry={answers.retry}
          isRetrying={answers.isRetrying}
        />
      </div>
    );
  const activation = activationQuery.data;
  if (!progress.loaded || !setup || !activation)
    return (
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 pt-8">
        <Skeleton className="h-16" />
        <Skeleton className="h-96" />
      </div>
    );

  // Where the person left off; on a first visit, the first step not done.
  const currentId =
    picked ??
    setup.currentStep ??
    SETUP_STEPS.find((step) => !isDone(step.id))?.id ??
    SETUP_STEPS[0].id;
  const index = SETUP_STEPS.findIndex((step) => step.id === currentId);
  const current = SETUP_STEPS[index];
  const next = SETUP_STEPS[index + 1];
  const previous = SETUP_STEPS[index - 1];
  const content = stepContent({
    step: current.id,
    projectId,
    activation,
    setup,
    answers,
  });

  const goTo = (step: DashboardSetupStepId, skipped?: DashboardSetupStepId) => {
    setPicked(step);
    save.mutate({ step, skipped });
  };
  // Leaving a step unfinished marks it skipped.
  const leaving = isDone(current.id) ? undefined : current.id;
  const toDashboard = () =>
    void navigate({ to: "/p/$projectId", params: { projectId } });

  const subtitle = (id: DashboardSetupStepId) => {
    const step = SETUP_STEPS.find((entry) => entry.id === id)!;
    const values = answers.answers!;
    if (id === "website" && values.website) return values.website;
    if (id === "business" && isDone("business")) {
      const competitors = values.competitors
        ? values.competitors.split(", ").length
        : 0;
      const business = values.business_overview.trim().split(/[.\n]/)[0];
      return [business, competitors ? plural(competitors, "competitor") : ""]
        .filter(Boolean)
        .join(" · ");
    }
    if (id === "agent") return "Optional";
    return fillsLine(step) ?? step.description;
  };
  // Steps 1 to 3 are what onboarding asks.
  const fromOnboarding = (id: DashboardSetupStepId) =>
    setup.onboardingCompleted &&
    (id === "website" || id === "business" || id === "gsc");

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 pt-8 pb-18 text-[15px]">
      <div>
        <h1 className="text-[26px] leading-tight font-medium tracking-[-0.02em]">
          Set up your dashboard
        </h1>
        <p className="mt-1 text-muted-foreground">
          Each step fills one or more cards on your dashboard. What you told us
          in onboarding is already here. Stop any time and you’ll come back to
          the same step.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between gap-4 text-sm">
          <span>
            {progress.cardsReady} of {SETUP_CARDS.length} dashboard cards ready
          </span>
          <span className="text-muted-foreground">
            Step {index + 1} of {SETUP_STEPS.length}
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={SETUP_CARDS.length}
          aria-valuenow={progress.cardsReady}
          aria-label="Dashboard cards ready"
          className="flex gap-1"
        >
          {SETUP_CARDS.map((card) => (
            <span
              key={card.id}
              title={card.label}
              className={cn(
                "h-1.5 flex-1 rounded-[3px]",
                setup.ready[card.id] ? "bg-primary" : "bg-border",
              )}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col items-start gap-6 lg:flex-row">
        <nav
          aria-label="Setup steps"
          className="flex w-full flex-col gap-0.5 rounded-xl bg-card p-2.5 lg:sticky lg:top-4 lg:w-[380px] lg:flex-none"
        >
          {SETUP_STEPS.map((step, position) => {
            const done = isDone(step.id);
            const active = step.id === current.id;
            const skipped = !done && setup.skipped.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left",
                  active ? "bg-muted" : "hover:bg-muted/50",
                )}
                onClick={() => goTo(step.id)}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-7 flex-none items-center justify-center rounded-full text-[13px] font-medium",
                    active
                      ? "border-2 border-primary text-primary"
                      : done
                        ? "bg-border"
                        : "border border-border text-muted-foreground",
                  )}
                >
                  {position + 1}
                </span>
                <span className="min-w-0 flex-auto">
                  <span
                    className={cn(
                      "block",
                      active && "font-medium",
                      !done && !active && !skipped && "text-foreground/80",
                    )}
                  >
                    {step.title}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {subtitle(step.id)}
                  </span>
                </span>
                <span className="flex flex-none flex-col items-end gap-0.5 text-[13px]">
                  {done ? (
                    <span className="text-success">
                      {fromOnboarding(step.id)
                        ? "From onboarding"
                        : step.id === "agent"
                          ? "Connected"
                          : "Done"}
                    </span>
                  ) : skipped ? (
                    <>
                      <span className="text-muted-foreground">Skipped</span>
                      {step.id === "gsc" || step.id === "ga4" ? (
                        <span className="underline">Connect</span>
                      ) : null}
                    </>
                  ) : null}
                </span>
              </button>
            );
          })}
        </nav>

        <section
          aria-label={current.title}
          className="flex w-full min-w-0 flex-1 flex-col gap-5"
        >
          <div className="flex flex-col gap-4 rounded-xl bg-card p-5">
            <div>
              <h2 className="text-xl font-medium">{current.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {current.description}
              </p>
            </div>
            {content.main}
          </div>
          {content.added}
          {save.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Could not save your place. Try again.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {previous ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 px-3.5"
                onClick={() => goTo(previous.id)}
              >
                Back
              </Button>
            ) : null}
            <span className="flex-auto" />
            <Button
              type="button"
              variant="link"
              className="h-11 px-3.5 text-foreground/80 underline"
              onClick={() =>
                save.mutate({ step: current.id }, { onSuccess: toDashboard })
              }
            >
              Finish later
            </Button>
            {next ? (
              <Button
                type="button"
                className="h-11 px-4.5"
                onClick={() => goTo(next.id, leaving)}
              >
                Next: {next.title}
              </Button>
            ) : (
              <Button
                type="button"
                className="h-11 px-4.5"
                onClick={() =>
                  save.mutate(
                    { step: current.id, skipped: leaving },
                    { onSuccess: toDashboard },
                  )
                }
              >
                See dashboard
              </Button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
