import { z } from "zod";
import { AuthRepository } from "@/server/auth/repositories/AuthRepository";
import { autumn } from "@/server/billing/autumn";
import { AUTUMN_SAM_CREDITS_FEATURE_ID } from "@/shared/billing";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { verifySamPass } from "@/server/sam-api/pass";

const tokens = z.int().nonnegative();
const usageSchema = z.object({
  id: z.uuid(),
  modelId: z.string().min(1),
  inputTokens: tokens,
  outputTokens: tokens,
  cachedInputTokens: tokens.default(0),
  cacheCreationInputTokens: tokens.default(0),
  reasoningTokens: tokens.default(0),
});

export async function handleSamUsageRequest(
  request: Request,
): Promise<Response> {
  if (!(await isHostedServerAuthMode())) {
    return new Response("Not Found", { status: 404 });
  }
  const pass = await verifySamPass(request);
  if (!pass) return new Response("Unauthorized", { status: 401 });
  const usage = usageSchema.parse(await request.json());

  // Autumn prices the model and its cached and reasoning tokens. Mastra's
  // totals include those pools; Autumn wants each one counted once.
  const result = await autumn
    .trackTokens(
      {
        customerId: pass.organizationId,
        featureId: AUTUMN_SAM_CREDITS_FEATURE_ID,
        modelId: usage.modelId,
        // Never below zero: Autumn reads a negative count as a refund.
        inputTokens: Math.max(
          0,
          usage.inputTokens -
            usage.cachedInputTokens -
            usage.cacheCreationInputTokens,
        ),
        cacheReadTokens: usage.cachedInputTokens,
        cacheWriteTokens: usage.cacheCreationInputTokens,
        outputTokens: Math.max(0, usage.outputTokens - usage.reasoningTokens),
        reasoningTokens: usage.reasoningTokens,
        // The step already cost money: charge all of it, not what fits.
        overageBehavior: "overflow",
        async: false,
        properties: {
          project_id: pass.projectId,
          user_id: pass.sub,
          session_id: pass.sessionId,
        },
      },
      // Autumn refuses a repeat of the same key, so a retry never charges twice.
      { headers: { "Idempotency-Key": usage.id }, retryCodes: ["429"] },
    )
    .catch((error: unknown) => {
      // Autumn's answer to a key it has already charged.
      if (
        error instanceof Error &&
        "statusCode" in error &&
        error.statusCode === 409
      ) {
        return null;
      }
      throw error;
    });

  // A removed member's run stops, after paying for the step it took.
  const membership = await AuthRepository.getMembership(
    pass.sub,
    pass.organizationId,
  );
  if (!membership) return new Response("Unauthorized", { status: 401 });
  const left = result && "balance" in result ? result.balance?.remaining : 1;
  return new Response(null, { status: (left ?? 0) > 0 ? 204 : 402 });
}
