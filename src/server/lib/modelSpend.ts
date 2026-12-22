import { requireOpenRouterCostUsd } from "@/server/lib/chatAgent";

/**
 * Spends every model step, failed attempts included. The AI SDK drops errors
 * thrown in onStepFinish, so a missing cost is read, and thrown, after.
 */
export async function spendSteps<T>(
  spend: (costUsd: number) => void,
  call: (
    onStepFinish: (step: { providerMetadata?: unknown }) => void,
  ) => Promise<T>,
) {
  const steps: unknown[] = [];
  const spendAll = async () => {
    for (const metadata of steps)
      spend(await requireOpenRouterCostUsd(metadata));
  };
  let result: T;
  try {
    result = await call((step) => void steps.push(step.providerMetadata));
  } catch (error) {
    // The call's own error stays the one thrown; a missing cost rides along.
    await spendAll().catch((costError: unknown) => {
      console.error("model-spend.cost-missing", costError);
      if (error instanceof Error) error.cause ??= costError;
    });
    throw error;
  }
  await spendAll();
  return result;
}
