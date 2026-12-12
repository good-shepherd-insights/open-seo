import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ActionPlanService } from "@/server/features/action-plan/ActionPlanService";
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
  .handler(({ context }) =>
    savedResult({
      kind: "action_plan",
      context,
      target: context.project.domain ?? "",
      request: { projectId: context.projectId },
      fetch: () => ActionPlanService.buildPlan(context.project),
    }),
  );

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
  .handler(async ({ context }) => {
    const [newest] = await SavedResultRepository.listByKind(
      context.projectId,
      "action_plan",
    );
    if (!newest) return null;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only by ActionPlanService.buildPlan through savedResult
    const plan = newest.payload as ActionPlan;
    return { ...plan, savedAt: newest.fetchedAt };
  });
