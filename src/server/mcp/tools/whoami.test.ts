import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";
import { balance, billingAccount } from "@/server/billing-management/testing";
import { whoamiTool } from "./whoami";
import { makeToolContext, textContent } from "./tool-test-support";

const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  isHosted: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({
  billing: { account: mocks.account },
}));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: mocks.isHosted,
  isEveryAppServerAuthMode: async () => false,
}));
vi.mock("@/server/lib/posthog", () => ({ captureServerEvent: vi.fn() }));

const context = makeToolContext();
const withBalances = (monthly: number | null, topup: number | null) =>
  billingAccount({
    balances: {
      ...(monthly === null
        ? {}
        : { [AUTUMN_SEO_DATA_BALANCE_FEATURE_ID]: balance(monthly) }),
      ...(topup === null
        ? {}
        : { [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: balance(topup) }),
    },
  });

beforeEach(() => {
  mocks.isHosted.mockResolvedValue(true);
  mocks.account.mockReset();
  mocks.account.mockResolvedValue(withBalances(500, null));
});

describe("whoami", () => {
  it("reads the organization's balance from billing", async () => {
    const result = await whoamiTool.handler({}, context);

    expect(mocks.account).toHaveBeenCalledWith(context.auth.organizationId);
    expect(result.structuredContent.creditsRemaining).toBe(500);
    expect(result._meta?.creditsRemaining).toBe(500);
    expect(textContent(result)).toContain("Credits remaining: 500");
  });

  it.each([
    { monthly: 0, topup: null, expected: 0 },
    { monthly: 200, topup: 75, expected: 275 },
    { monthly: 0, topup: 75, expected: 75 },
  ])(
    "reports $expected credits for $monthly base and $topup top-up",
    async ({ monthly, topup, expected }) => {
      mocks.account.mockResolvedValue(withBalances(monthly, topup));

      const result = await whoamiTool.handler({}, context);

      expect(result.structuredContent.creditsRemaining).toBe(expected);
    },
  );

  it.each([
    { name: "missing base balance", fail: false },
    { name: "billing outage", fail: true },
  ])("reports unknown for a $name, keeping the account", async ({ fail }) => {
    if (fail) mocks.account.mockRejectedValue(new Error("Billing unavailable"));
    else mocks.account.mockResolvedValue(withBalances(null, 75));

    const result = await whoamiTool.handler({}, context);

    expect(result.structuredContent).toMatchObject({
      userEmail: context.auth.userEmail,
      mode: "hosted",
      creditsRemaining: null,
    });
    expect(result._meta).toBeUndefined();
    expect(textContent(result)).toContain("Credits remaining: unknown");
  });

  it("avoids billing in self-hosted mode", async () => {
    mocks.isHosted.mockResolvedValue(false);

    const result = await whoamiTool.handler({}, context);

    expect(result.structuredContent).toMatchObject({
      mode: "self-hosted",
      creditsRemaining: null,
    });
    expect(mocks.account).not.toHaveBeenCalled();
  });
});
