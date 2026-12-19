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
  try {
    return await call((step) => void steps.push(step.providerMetadata));
  } finally {
    for (const metadata of steps)
      spend(await requireOpenRouterCostUsd(metadata));
  }
}
