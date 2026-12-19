import { AUTUMN_SAM_CREDITS_FEATURE_ID } from "@/shared/billing";
import { billing } from "@/server/billing-management/client";
import { AppError } from "@/server/lib/errors";

// SAM is the one exception to the price table (shared/prices.ts): its tokens
// are priced per model in Autumn's dashboard, on SAM's own sam_ai_credits
// pool, so each step is charged after it runs instead of held and settled.

/** Whether the organization has SAM credits to start a message on. */
export async function hasSamCredits(organizationId: string) {
  const balance = (await billing.account(organizationId)).balances[
    AUTUMN_SAM_CREDITS_FEATURE_ID
  ];
  return Boolean(balance && (balance.unlimited || balance.remaining >= 1));
}

/** One SAM model step's token counts, as Mastra reports them. */
type SamStepUsage = {
  /** Idempotency key: a step reported twice is charged once. */
  id: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  cacheCreationInputTokens: number;
  reasoningTokens: number;
};

/**
 * Charges one finished step at billing's price for its model, all of it even
 * past the balance (the step already cost money). Resolves whether credits
 * are left for the next step.
 */
export async function chargeSamStep(step: {
  organizationId: string;
  projectId: string;
  userId: string;
  sessionId: string;
  usage: SamStepUsage;
}): Promise<boolean> {
  const { usage } = step;
  // Billing prices the model and its cached and reasoning tokens. Mastra's
  // totals include those pools; billing wants each one counted once, and
  // reads a negative count as a refund.
  const result = await billing.trackTokens({
    id: usage.id,
    organizationId: step.organizationId,
    feature: AUTUMN_SAM_CREDITS_FEATURE_ID,
    model: usage.modelId,
    tokens: {
      input: Math.max(
        0,
        usage.inputTokens -
          usage.cachedInputTokens -
          usage.cacheCreationInputTokens,
      ),
      cacheRead: usage.cachedInputTokens,
      cacheWrite: usage.cacheCreationInputTokens,
      output: Math.max(0, usage.outputTokens - usage.reasoningTokens),
      reasoning: usage.reasoningTokens,
    },
    properties: {
      // The usage record every charge writes (see charge/index.ts).
      action: "samStep",
      label: "SAM",
      detail: usage.modelId,
      creditFeature: "agent",
      projectId: step.projectId,
      project_id: step.projectId,
      user_id: step.userId,
      session_id: step.sessionId,
    },
  });
  if (result.state === "rejected") {
    throw new AppError(
      "INTERNAL_ERROR",
      `billing refused SAM step ${usage.id}`,
    );
  }
  // A repeat or an unknown outcome has no balance: let the next step ask.
  return (result.remaining ?? 1) > 0;
}
