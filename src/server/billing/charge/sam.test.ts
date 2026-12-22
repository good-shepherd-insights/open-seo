import { beforeEach, describe, expect, it, vi } from "vitest";

const { trackTokens, account } = vi.hoisted(() => ({
  trackTokens: vi.fn<(args: object) => Promise<unknown>>(),
  account: vi.fn(),
}));
vi.mock("@/server/billing-management/client", () => ({
  billing: { trackTokens, account },
}));

import { chargeSamStep, hasSamCredits } from "@/server/billing/charge/sam";
import { balance, billingAccount } from "@/server/billing-management/testing";

const step = {
  organizationId: "org_1",
  projectId: "proj_1",
  userId: "user_1",
  sessionId: "sess_1",
  usage: {
    id: "step_1",
    modelId: "anthropic/claude",
    inputTokens: 1000,
    outputTokens: 300,
    cachedInputTokens: 600,
    cacheCreationInputTokens: 100,
    reasoningTokens: 200,
  },
};

beforeEach(() => {
  trackTokens.mockResolvedValue({ state: "done", remaining: 50 });
});

describe("chargeSamStep", () => {
  it("charges each token pool once, idempotently, with the usage record", async () => {
    expect(await chargeSamStep(step)).toBe(true);
    expect(trackTokens.mock.calls[0]?.[0]).toMatchObject({
      id: "step_1",
      organizationId: "org_1",
      feature: "sam_ai_credits",
      model: "anthropic/claude",
      tokens: {
        input: 300,
        cacheRead: 600,
        cacheWrite: 100,
        output: 100,
        reasoning: 200,
      },
      properties: {
        action: "samStep",
        label: "SAM",
        detail: "anthropic/claude",
        creditFeature: "agent",
        projectId: "proj_1",
      },
    });
  });

  it("reports no credits left once a step spends the balance", async () => {
    trackTokens.mockResolvedValue({ state: "done", remaining: -3 });
    expect(await chargeSamStep(step)).toBe(false);
  });

  it("lets the next step ask when the outcome is unknown", async () => {
    trackTokens.mockResolvedValue({ state: "uncertain" });
    expect(await chargeSamStep(step)).toBe(true);
  });

  it("fails when billing refuses the step", async () => {
    trackTokens.mockResolvedValue({ state: "rejected" });
    await expect(chargeSamStep(step)).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });
});

describe("hasSamCredits", () => {
  it("needs a SAM balance of at least one credit", async () => {
    account.mockResolvedValue(billingAccount());
    expect(await hasSamCredits("org_1")).toBe(false);
    account.mockResolvedValue(
      billingAccount({ balances: { sam_ai_credits: balance(5) } }),
    );
    expect(await hasSamCredits("org_1")).toBe(true);
  });
});
