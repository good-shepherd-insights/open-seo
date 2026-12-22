import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/lib/errors";

const callSam = vi.fn();
vi.mock("cloudflare:workers", () => ({ waitUntil: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getHostedBaseUrl: () => "https://app" }));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
}));
vi.mock("@/middleware/ensure-user/resolve", () => ({
  resolveUserContextFromHeaders: async () => ({
    userId: "u1",
    organizationId: "wp-old",
  }),
}));
vi.mock("@/server/features/sam/SamSessionRepository", () => ({
  SamSessionRepository: {
    getActiveSession: async () => ({ projectId: "p1" }),
  },
}));
vi.mock("@/server/features/projects/services/ProjectService", () => ({
  ProjectService: {
    getAccessibleProject: async () => ({
      id: "p1",
      name: "P",
      domain: null,
      locationCode: 2840,
      languageCode: "en",
    }),
  },
}));
vi.mock("@/server/sam-api/pass", () => ({ callSam }));
vi.mock("@/server/billing/charge/sam", () => ({
  hasSamCredits: async () => {
    throw new AppError(
      "BILLING_NOT_LINKED",
      "wp-old has no Zitadel organization to bill",
    );
  },
}));
const { handleSamChatRequest } = await import("./chat");

describe("SAM chat send", () => {
  it("refuses an organization billing has no account for, without starting SAM", async () => {
    const response = await handleSamChatRequest(
      new Request("https://app/api/sam/chat/s1/send", {
        method: "POST",
        headers: { origin: "https://app" },
        body: JSON.stringify({ text: "hi" }),
      }),
      "s1",
      "send",
    );
    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("BILLING_NOT_LINKED");
    expect(callSam).not.toHaveBeenCalled();
  });
});
