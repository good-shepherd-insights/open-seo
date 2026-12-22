import { describe, expect, it, vi } from "vitest";
import { generateText } from "ai";
import { MockLanguageModelV3 } from "ai/test";

vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
}));

import { spendSteps } from "./modelSpend";

const model = (
  providerMetadata: Record<string, { usage?: { cost: number } }>,
) =>
  new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: "text", text: "ok" }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: {
          total: 1,
          noCache: 1,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      providerMetadata,
      warnings: [],
    }),
  });
const run = (metadata: Parameters<typeof model>[0], spend = vi.fn()) =>
  spendSteps(spend, (onStepFinish) =>
    generateText({ model: model(metadata), prompt: "hi", onStepFinish }),
  );

describe("spendSteps, with the real AI SDK", () => {
  it("spends each step's OpenRouter cost", async () => {
    const spend = vi.fn();

    await run({ openrouter: { usage: { cost: 0.01 } } }, spend);

    expect(spend).toHaveBeenCalledExactlyOnceWith(0.01);
  });

  it("fails when a hosted step reports no cost", async () => {
    await expect(run({})).rejects.toThrow();
  });

  it("keeps a failed call's own error, with the missing cost as its cause", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const failed = spendSteps(vi.fn(), async (onStepFinish) => {
      onStepFinish({ providerMetadata: {} });
      throw new Error("model failed");
    });

    const error = await failed.catch((caught: unknown) => caught);
    expect(error).toHaveProperty("message", "model failed");
    expect(error).toHaveProperty("cause.name", "ZodError");
    expect(logged).toHaveBeenCalledOnce();
  });
});
