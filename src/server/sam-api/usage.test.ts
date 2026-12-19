import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/lib/errors";

vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
}));
vi.mock("@/server/sam-api/pass", () => ({
  verifySamPass: async () => ({
    sub: "u1",
    organizationId: "wp-old",
    projectId: "p1",
    sessionId: "s1",
  }),
}));
vi.mock("@/server/auth/repositories/AuthRepository", () => ({
  AuthRepository: { getMembership: async () => ({ role: "owner" }) },
}));
vi.mock("@/server/billing/charge/sam", () => ({
  chargeSamStep: async () => {
    throw new AppError(
      "BILLING_NOT_LINKED",
      "wp-old has no Zitadel organization to bill",
    );
  },
}));
const { handleSamUsageRequest } = await import("./usage");

describe("SAM usage", () => {
  it("refuses a step for an organization billing has no account for", async () => {
    const response = await handleSamUsageRequest(
      new Request("https://app/api/sam/usage", {
        method: "POST",
        body: JSON.stringify({
          id: crypto.randomUUID(),
          modelId: "m",
          inputTokens: 1,
          outputTokens: 1,
        }),
      }),
    );
    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("BILLING_NOT_LINKED");
  });
});
