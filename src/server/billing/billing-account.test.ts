import { describe, expect, it, vi } from "vitest";
import {
  AUTUMN_MANAGED_ACCESS_FEATURE_ID,
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  AUTUMN_STARTER_OFFER_PLAN_ID,
} from "@/shared/billing";
import { balance, billingAccount } from "@/server/billing-management/testing";

const { accountMock } = vi.hoisted(() => ({ accountMock: vi.fn() }));

vi.mock("@/server/billing-management/client", () => ({
  billing: { account: accountMock },
}));

import {
  getOrganizationBillingAccount,
  starterOfferOpen,
} from "./billing-account";

const context = {
  organizationId: "org_1",
  userEmail: "owner@example.com",
  userId: "user_1",
};
const plan = (id: string, name: string, extra = {}) => ({
  id,
  name,
  status: "active",
  priced: true,
  pastDue: false,
  canceledAt: null,
  ...extra,
});

describe("getOrganizationBillingAccount", () => {
  it("follows the paid entitlement for the plan and reads credits in USD", async () => {
    accountMock.mockResolvedValueOnce(
      billingAccount({
        flags: {
          [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: "friends_and_family_2" },
          [AUTUMN_MANAGED_ACCESS_FEATURE_ID]: { plan: null },
        },
        balances: {
          [AUTUMN_SEO_DATA_BALANCE_FEATURE_ID]: {
            ...balance(1500, 27000),
            resetsAt: 1_790_000_000_000,
            // Credits left from the plan before an upgrade share the balance
            // until the refill; they are not part of the monthly grant.
            grants: { free: 7000, friends_and_family_2: 20000 },
          },
          [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: balance(2500),
        },
        plans: [
          plan("friends_and_family_2", "Friends & Family", { pastDue: true }),
        ],
      }),
    );

    await expect(getOrganizationBillingAccount(context)).resolves.toEqual({
      planStatus: "paid",
      paidPlanId: "friends_and_family_2",
      paidPlanName: "Friends & Family",
      monthlyCreditsUsd: 20,
      monthlyRemainingUsd: 1.5,
      topUpRemainingUsd: 2.5,
      hasManagedAccess: true,
      isPastDue: true,
      monthlyRefillsAt: 1_790_000_000_000,
      invoiceEmailsEnabled: true,
      autoReload: null,
      // No top-up purchase to price a reload from, so turning it on buys one.
      autoReloadPrimesOnEnable: true,
      hasSamAddon: false,
      starterOfferOpen: false,
    });
    // The organization is the billing identity.
    expect(accountMock).toHaveBeenCalledWith("org_1");

    accountMock.mockResolvedValueOnce(
      billingAccount({
        flags: { [AUTUMN_MANAGED_ACCESS_FEATURE_ID]: { plan: null } },
      }),
    );

    await expect(getOrganizationBillingAccount(context)).resolves.toMatchObject(
      { planStatus: "free", paidPlanId: null, hasManagedAccess: true },
    );
  });

  it("gives no refill date for a paid plan canceled at period end", async () => {
    accountMock.mockResolvedValueOnce(
      billingAccount({
        flags: { [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: "base-plan" } },
        balances: {
          [AUTUMN_SEO_DATA_BALANCE_FEATURE_ID]: {
            ...balance(0),
            resetsAt: 1_790_000_000_000,
          },
        },
        plans: [plan("base-plan", "Plan", { canceledAt: 1_789_000_000_000 })],
      }),
    );

    await expect(getOrganizationBillingAccount(context)).resolves.toMatchObject(
      { monthlyRefillsAt: null },
    );
  });

  it("reads auto-reload in USD with the cycle's spend against the budget and the last failure", async () => {
    accountMock.mockResolvedValueOnce(
      billingAccount({
        balances: {
          [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: balance(12000),
        },
        purchases: ["credit-top-up"],
        autoTopUps: {
          [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: {
            enabled: true,
            threshold: 5000,
            quantity: 20000,
            maxPurchasesPerMonth: 11,
            budget: { limit: 100000, used: 42500 },
            failure: { reason: "charge_failed", at: 1_000 },
          },
        },
      }),
    );

    await expect(getOrganizationBillingAccount(context)).resolves.toMatchObject(
      {
        autoReload: {
          enabled: true,
          thresholdUsd: 5,
          amountUsd: 20,
          monthlyLimitUsd: 100,
          spentUsd: 42.5,
          failure: { reason: "charge_failed", at: 1_000 },
        },
        // Credits above the threshold: the failed reload is retried by
        // billing when they run low, not charged again now.
        autoReloadPrimesOnEnable: false,
      },
    );
  });
});

describe("starterOfferOpen", () => {
  it("is open once, for a Free account only", () => {
    expect(starterOfferOpen(billingAccount())).toBe(true);
    expect(
      starterOfferOpen(
        billingAccount({ purchases: [AUTUMN_STARTER_OFFER_PLAN_ID] }),
      ),
    ).toBe(false);
    expect(
      starterOfferOpen(
        billingAccount({
          flags: { [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: "plan" } },
        }),
      ),
    ).toBe(false);
  });
});
