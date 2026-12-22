import { describe, expect, it, vi } from "vitest";

const { generateText, modelCost, spend } = vi.hoisted(() => ({
  generateText: vi.fn(),
  modelCost: vi.fn(),
  spend: vi.fn(),
}));
vi.mock("ai", () => ({
  generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/chatAgent", () => ({
  requireOpenRouterCostUsd: modelCost,
}));
vi.mock("@/server/lib/openrouter", () => ({
  buildChatAgentModel: vi.fn(),
  requireOpenRouterAccess: vi.fn(),
}));
vi.mock("@/server/lib/runtime-env", () => ({ getOptionalEnvValue: vi.fn() }));
vi.mock("@/server/billing/researchSpend", () => ({
  chargeResearch: (
    _customer: unknown,
    _price: unknown,
    _options: unknown,
    work: (spendCost: unknown) => unknown,
  ) => work(spend),
}));
vi.mock("@/server/features/projects/repositories/ProjectRepository", () => ({
  ProjectRepository: {
    getProjectForOrganization: async () => ({
      name: "Saved",
      brandName: null,
      domain: "saved.com",
    }),
  },
}));
vi.mock(
  "@/server/features/project-context/repositories/ProjectContextRepository",
  () => ({
    ProjectContextRepository: {
      listSections: async () => [],
      listCompetitors: async () => [],
    },
  }),
);
vi.mock("../repositories/AiVisibilityRepository", () => ({
  AiVisibilityRepository: { getConfiguration: async () => null },
}));

import { generateAiPrompts } from "./aiPromptSuggestions";
import { customer } from "./aiVisibilityTestFixtures";

const input = {
  projectId: "project",
  excludePrompts: [],
  locationCode: 2840,
  languageCode: "en",
};

describe("generateAiPrompts", () => {
  it.each([
    { cost: 0.002, spent: [[0.002]] },
    { cost: new Error("no cost"), spent: [] },
  ])(
    "spends the model cost, or fails without it: $cost",
    async ({ cost, spent }) => {
      if (cost instanceof Error) modelCost.mockRejectedValue(cost);
      else modelCost.mockResolvedValue(cost);
      generateText.mockImplementation(
        async ({
          onStepFinish,
        }: {
          onStepFinish: (step: object) => unknown;
        }) => {
          // Like the AI SDK, which drops errors thrown in onStepFinish.
          try {
            await onStepFinish({});
          } catch {}
          return {
            output: {
              name: "Seo tools",
              prompts: [1, 2, 3, 4, 5].map((n) => `Seo tool question ${n}?`),
            },
          };
        },
      );

      const generated = generateAiPrompts(input, customer);

      if (cost instanceof Error) await expect(generated).rejects.toThrow(cost);
      else await generated;
      expect(spend.mock.calls).toEqual(spent);
    },
  );
});
