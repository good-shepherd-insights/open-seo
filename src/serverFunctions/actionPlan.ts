import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  ActionPlanService,
  withoutSnippetSteps,
} from "@/server/features/action-plan/ActionPlanService";
import { syncActionPlanReport } from "@/server/features/action-plan/actionPlanShare";
import { AppError, describeError } from "@/server/lib/errors";
import { savedResult } from "@/server/features/saved-results/savedResult";
import { SavedResultRepository } from "@/server/features/saved-results/SavedResultRepository";
import type { ActionPlan } from "@/shared/action-plan";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectInput = z.object({ projectId: z.string().min(1) });

/**
 * The project's Action plan: the saved one, or a new one built from the
 * project's own answers and saved tool results. Update plan builds it again.
 * Building it reads stored data and Search Console only: nothing is billed.
 */
export const getActionPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectInput)
  .handler(async ({ context }) => {
    const saved = await savedResult({
      kind: "action_plan",
      context,
      target: context.project.domain ?? "",
      request: { projectId: context.projectId },
      fetch: () => ActionPlanService.buildPlan(context.project),
    });
    const plan = { ...saved, steps: withoutSnippetSteps(saved.steps) };
    // A shared plan's public link always shows the latest plan. A failed
    // refresh is logged and leaves the old link in place: it never blocks the
    // plan itself.
    await syncActionPlanReport({
      projectId: context.projectId,
      organizationId: context.organizationId,
      userId: context.userId,
      plan,
      create: false,
    }).catch((error: unknown) => {
      console.error(
        `action plan report refresh failed: ${describeError(error)}`,
      );
    });
    return plan;
  });

/**
 * The report behind the plan's Share dialog, written from the latest saved
 * plan. The dialog's Public link toggle then shares or unshares that report.
 */
export const prepareActionPlanShare = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectInput)
  .handler(async ({ context }) => {
    const plan = await newestSavedPlan(context.projectId);
    if (!plan) {
      throw new AppError("VALIDATION_ERROR", "Make your action plan first.");
    }
    const report = await syncActionPlanReport({
      projectId: context.projectId,
      organizationId: context.organizationId,
      userId: context.userId,
      plan,
      create: true,
    });
    if (!report) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Another report is named Action plan. Rename it on the Reports page, then share again.",
      );
    }
    return report;
  });

export const getActionPlanDone = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectInput)
  .handler(({ context }) => ActionPlanService.listDone(context.projectId));

export const setActionPlanStepDone = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectInput.extend({
      stepKey: z.string().min(1).max(300),
      done: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    await ActionPlanService.setDone(context.projectId, data.stepKey, data.done);
    return { ok: true };
  });

/**
 * The saved plan only, for the dashboard: null until the plan page has made
 * one. Never builds a plan, so opening the dashboard reads nothing new.
 */
export const getSavedActionPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectInput)
  .handler(({ context }) => newestSavedPlan(context.projectId));

async function newestSavedPlan(projectId: string) {
  const [newest] = await SavedResultRepository.listByKind(
    projectId,
    "action_plan",
  );
  if (!newest) return null;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only by ActionPlanService.buildPlan through savedResult
  const plan = newest.payload as ActionPlan;
  return {
    ...plan,
    steps: withoutSnippetSteps(plan.steps),
    savedAt: newest.fetchedAt,
  };
}

/** SAM findings added to the plan by hand. Free: stored rows only. */
export const getActionPlanFindings = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectInput)
  .handler(({ context }) => ActionPlanService.listFindings(context.projectId));

export const addSamFindingToActionPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectInput.extend({
      card: z.string().trim().min(1).max(80),
      text: z.string().trim().min(1).max(500),
    }),
  )
  .handler(({ data, context }) =>
    ActionPlanService.addFinding({
      projectId: context.projectId,
      card: data.card,
      text: data.text,
      createdByUserId: context.userId,
    }),
  );

const findingInput = projectInput.extend({ id: z.string().min(1).max(100) });

export const removeSamFindingFromActionPlan = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(findingInput)
  .handler(async ({ data, context }) => {
    await ActionPlanService.removeFinding(context.projectId, data.id);
    return { ok: true };
  });

export const setSamFindingDone = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(findingInput.extend({ done: z.boolean() }))
  .handler(async ({ data, context }) => {
    await ActionPlanService.setFindingDone(
      context.projectId,
      data.id,
      data.done,
    );
    return { ok: true };
  });
