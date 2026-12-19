import { describe, expect, it } from "vitest";
import type { BillingAccount } from "@/server/billing-management/schema";
import { AUTUMN_PAID_PLAN_FEATURE_ID } from "@/shared/billing";
import {
  deriveBillingCustomerStatusSnapshot,
  storedBillingAccount,
} from "./customer-status-model";

const plan = (
  id: string,
  extra: Partial<BillingAccount["plans"][number]> = {},
) => ({
  id,
  name: id,
  status: "active",
  priced: true,
  pastDue: false,
  canceledAt: null,
  ...extra,
});
const account = (
  paidPlan: string | null,
  plans: BillingAccount["plans"],
): BillingAccount => ({
  plans,
  purchases: [],
  flags: paidPlan ? { [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: paidPlan } } : {},
  balances: {},
  receipts: true,
  hasPaymentMethod: true,
  autoTopUps: {},
});

describe("deriveBillingCustomerStatusSnapshot", () => {
  it.each([
    {
      name: "an active paid plan is paying",
      input: account("pro-plan", [plan("pro-plan")]),
      expected: {
        isPaying: true,
        paidPlanId: "pro-plan",
        paidPlanStatus: "active",
        pastDue: false,
        canceledAt: null,
        paidPlanPriced: true,
      },
    },
    {
      name: "lifecycle fields come off the paid subscription",
      input: account("base-plan", [
        plan("base-plan", { pastDue: true, canceledAt: 1_790_000_000_000 }),
      ]),
      expected: {
        isPaying: true,
        pastDue: true,
        canceledAt: 1_790_000_000_000,
      },
    },
    {
      name: "no paid entitlement stays queryable but not paying",
      input: account(null, [plan("free", { priced: false })]),
      expected: {
        isPaying: false,
        paidPlanId: null,
        paidPlanStatus: null,
        paidPlanPriced: null,
      },
    },
    {
      name: "the active row wins when the plan has several",
      input: account("base-plan", [
        plan("base-plan", { status: "scheduled" }),
        plan("base-plan"),
      ]),
      expected: { isPaying: true, paidPlanStatus: "active" },
    },
  ])("$name", ({ input, expected }) => {
    expect(deriveBillingCustomerStatusSnapshot("org_1", input)).toMatchObject({
      organizationId: "org_1",
      ...expected,
    });
  });

  it("reads back what it stored, and nothing from a pre-billing-management row", () => {
    const input = account("base-plan", [plan("base-plan")]);
    const { customerJson } = deriveBillingCustomerStatusSnapshot("o", input);
    expect(storedBillingAccount(customerJson)).toEqual(input);
    expect(
      storedBillingAccount(JSON.stringify({ id: "o", flags: {} })),
    ).toBeNull();
    expect(storedBillingAccount("not json")).toBeNull();
  });
});
