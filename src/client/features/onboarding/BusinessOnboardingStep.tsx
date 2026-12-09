import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@/client/components/Spinner";
import { Button } from "@/client/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/client/components/ui/field";
import { Textarea } from "@/client/components/ui/textarea";
import { InsufficientCreditsError } from "@/client/features/billing/InsufficientCreditsError";
import { WizardFooter } from "@/client/features/onboarding/WizardFooter";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import type { ProjectSummary } from "@/client/features/projects/types";
import { WebsiteResearchProgress } from "@/client/features/projects/WebsiteResearchProgress";
import { WebsiteSetupReview } from "@/client/features/projects/WebsiteSetupReview";
import { getErrorCode } from "@/client/lib/error-messages";
import { updateProjectContext } from "@/serverFunctions/projectContext";
import {
  researchProjectWebsite,
  saveProjectWebsiteSetup,
} from "@/serverFunctions/projectWebsite";
import type { SaveProjectWebsiteSetup } from "@/types/schemas/projectWebsite";

const OTHER_GOAL = "Something else";
const GOALS = [
  "Get more leads or sales",
  "Rank for specific keywords",
  "Show up in AI answers",
  "Grow in my local area",
  OTHER_GOAL,
];

/**
 * Second onboarding step: read the website saved in the first, draft the
 * business context from it, and let the user check it before it is saved.
 * Without a website, or when the site can't be read, the user describes it.
 */
export function BusinessOnboardingStep({
  onNext,
  onBack,
}: {
  onNext: () => void;
  onBack: () => void;
}) {
  const project = useQuery(projectsQueryOptions()).data?.[0];
  return project ? (
    <BusinessContext
      key={project.id}
      project={project}
      onNext={onNext}
      onBack={onBack}
    />
  ) : (
    <Spinner size="sm" label="Checking…" />
  );
}

function BusinessContext({
  project,
  onNext,
  onBack,
}: {
  project: ProjectSummary;
  onNext: () => void;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const projectId = project.id;
  const [choice, setChoice] = useState<string | null>(null);
  const [otherGoal, setOtherGoal] = useState("");
  const goal = choice === OTHER_GOAL ? otherGoal : (choice ?? "");
  const [described, setDescribed] = useState("");
  // Reading starts on arrival: the website was just saved in the first step.
  // Research is paid, so it runs once: no retries, and Back then Continue
  // shows the same draft instead of reading the site again.
  const research = useQuery({
    queryKey: ["onboardingResearch", projectId, project.domain],
    queryFn: () =>
      researchProjectWebsite({
        data: { projectId, website: project.domain ?? "" },
      }),
    enabled: Boolean(project.domain),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const saveGoal = async () => {
    if (goal.trim())
      await updateProjectContext({
        data: {
          projectId,
          updates: [{ section: "current_goal", content: goal.trim() }],
        },
      });
  };
  const done = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["projectContext", projectId],
    });
    onNext();
  };
  const save = useMutation({
    mutationFn: async (
      accepted: Omit<SaveProjectWebsiteSetup, "projectId">,
    ) => {
      await saveProjectWebsiteSetup({ data: { ...accepted, projectId } });
      await saveGoal();
    },
    onSuccess: done,
  });
  const describe = useMutation({
    mutationFn: async () => {
      await updateProjectContext({
        data: {
          projectId,
          updates: [
            { section: "business_overview", content: described.trim() },
          ],
        },
      });
      await saveGoal();
    },
    onSuccess: done,
  });

  const goalField = (
    <Field>
      <FieldLabel id="onboarding-goal-label">
        What’s your main goal right now?
      </FieldLabel>
      <FieldDescription>Only you know this, so we ask.</FieldDescription>
      <div
        role="radiogroup"
        aria-labelledby="onboarding-goal-label"
        className="flex flex-wrap gap-2"
      >
        {GOALS.map((option) => (
          <Button
            key={option}
            type="button"
            role="radio"
            aria-checked={choice === option}
            variant={choice === option ? "default" : "outline"}
            size="sm"
            onClick={() => setChoice(option)}
          >
            {option}
          </Button>
        ))}
      </div>
      {choice === OTHER_GOAL && (
        <Textarea
          aria-label="Your main goal"
          value={otherGoal}
          onChange={(event) => setOtherGoal(event.target.value)}
          rows={2}
          maxLength={4000}
          autoFocus
        />
      )}
    </Field>
  );

  if (research.data)
    return (
      <WebsiteSetupReview
        bare
        projectId={projectId}
        research={research.data}
        draftedOverview
        title={`Here’s what we found about ${research.data.name}`}
        saving={save.isPending}
        error={save.isError}
        onSave={(accepted) => save.mutate(accepted)}
        onBack={onBack}
      >
        {goalField}
      </WebsiteSetupReview>
    );
  if (research.isFetching)
    return <WebsiteResearchProgress missingOverview missingCompetitors />;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        describe.mutate();
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Tell us about your business
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {research.isError
            ? "We couldn’t read your website, so describe it in a few lines."
            : "Without a website, a few lines are enough to get started."}
        </p>
      </div>
      {getErrorCode(research.error) === "INSUFFICIENT_CREDITS" && (
        <InsufficientCreditsError title="We couldn’t read your website" />
      )}
      <Field>
        <FieldLabel htmlFor="onboarding-business">
          What do you sell, to whom, and where?
        </FieldLabel>
        <Textarea
          id="onboarding-business"
          value={described}
          onChange={(event) => setDescribed(event.target.value)}
          rows={4}
          maxLength={4000}
          required
        />
      </Field>
      {goalField}
      <WizardFooter
        onBack={onBack}
        continueAction={
          <div className="flex gap-2">
            {research.isError && project.domain && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void research.refetch()}
              >
                Try reading again
              </Button>
            )}
            <Button
              type="submit"
              disabled={!described.trim() || describe.isPending}
            >
              Continue
            </Button>
          </div>
        }
      />
    </form>
  );
}
