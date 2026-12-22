import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";
import { balance, billingAccount } from "@/server/billing-management/testing";

const { accountMock } = vi.hoisted(() => ({ accountMock: vi.fn() }));

vi.mock("@/server/billing-management/client", () => ({
  billing: { account: accountMock },
}));

import {
  customerHasPaidPlan,
  getOrCreateOrganizationCustomer,
  getPaidPlanId,
  getUsageCreditsRemaining,
} from "./subscription";

describe("subscription billing", () => {
  beforeEach(() => accountMock.mockReset());

  it("reads the paid plan from the account's flags", async () => {
    accountMock.mockResolvedValue(
      billingAccount({
        flags: { [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: "base-plan" } },
      }),
    );

    await expect(customerHasPaidPlan("org_123")).resolves.toBe(true);
    await expect(getPaidPlanId("org_123")).resolves.toBe("base-plan");
    expect(accountMock).toHaveBeenCalledWith("org_123");
  });

  it("treats an account without the paid flag as free", async () => {
    accountMock.mockResolvedValue(billingAccount());

    await expect(customerHasPaidPlan("org_123")).resolves.toBe(false);
    await expect(getPaidPlanId("org_123")).resolves.toBeNull();
  });

  it("adds a missing top-up balance as zero", async () => {
    accountMock.mockResolvedValue(
      billingAccount({
        balances: { [AUTUMN_SEO_DATA_BALANCE_FEATURE_ID]: balance(250) },
      }),
    );

    await expect(getUsageCreditsRemaining("org_123")).resolves.toEqual({
      monthlyRemaining: 250,
      topupRemaining: 0,
      topupBudgetReached: false,
    });
  });

  it("fails closed when the account has no monthly balance", async () => {
    accountMock.mockResolvedValue(billingAccount());

    await expect(getUsageCreditsRemaining("org_123")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });

  it("holds top-up credits back once the auto-reload budget is spent", async () => {
    accountMock.mockResolvedValue(
      billingAccount({
        balances: {
          [AUTUMN_SEO_DATA_BALANCE_FEATURE_ID]: balance(0),
          [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: balance(75),
        },
        autoTopUps: {
          [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: {
            enabled: true,
            threshold: 10,
            quantity: 100,
            maxPurchasesPerMonth: 3,
            budget: { limit: 50, used: 50 },
            failure: null,
          },
        },
      }),
    );

    await expect(getUsageCreditsRemaining("org_123")).resolves.toEqual({
      monthlyRemaining: 0,
      topupRemaining: 0,
      topupBudgetReached: true,
    });
  });

  it("names the organization as its billing customer without a call", async () => {
    await expect(
      getOrCreateOrganizationCustomer({
        organizationId: "org_123",
        userId: "user_123",
        userEmail: "alice@example.com",
      }),
    ).resolves.toEqual({ id: "org_123" });
    expect(accountMock).not.toHaveBeenCalled();
  });
});
