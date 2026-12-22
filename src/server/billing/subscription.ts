import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import {
  AUTUMN_MANAGED_ACCESS_FEATURE_ID,
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";
import type { X402Payer } from "@/server/mcp/context";
import { billing } from "@/server/billing-management/client";
import { AppError } from "@/server/lib/errors";

export type BillingCustomerContext = Pick<
  EnsuredUserContext,
  "organizationId" | "userEmail" | "userId"
> & {
  projectId?: string;
  /** An agent wallet's spending cap applies (ToolAuthContext). */
  agentWalletId?: string;
  /** Paid by x402, not the org's credits (ToolAuthContext). */
  payer?: X402Payer;
};

/** The organization's billing customer. Billing links it at every Zitadel
 *  sign-in, so there is nothing to create here; callers only need `.id`. */
export function getOrCreateOrganizationCustomer(
  context: BillingCustomerContext,
): Promise<{ id: string }> {
  return Promise.resolve({ id: context.organizationId });
}

/** Whether the organization pays for a plan. Features don't ask this: Starter
 *  opens all of them (see customerHasFeatureAccess). */
export async function customerHasPaidPlan(customerId: string) {
  return (
    AUTUMN_PAID_PLAN_FEATURE_ID in (await billing.account(customerId)).flags
  );
}

/** Whether the organization's plan, Starter included, opens the features. */
export async function customerHasFeatureAccess(customerId: string) {
  return (
    AUTUMN_MANAGED_ACCESS_FEATURE_ID in
    (await billing.account(customerId)).flags
  );
}

/** The plan that grants the organization's paid entitlement. Null on the free
 *  plan and for paid access granted by hand. */
export async function getPaidPlanId(customerId: string) {
  return (
    (await billing.account(customerId)).flags[AUTUMN_PAID_PLAN_FEATURE_ID]
      ?.plan ?? null
  );
}

// Remaining shared usage credits: the monthly `usage_credits` balance plus the
// rolled-over `topup_credits` balance. `topupRemaining` is what can be spent
// now: 0 while the organization's monthly auto-reload budget is spent, which
// `topupBudgetReached` reports.
export async function getUsageCreditsRemaining(customerId: string): Promise<{
  monthlyRemaining: number;
  topupRemaining: number;
  topupBudgetReached: boolean;
}> {
  const account = await billing.account(customerId);
  const monthly = account.balances[AUTUMN_SEO_DATA_BALANCE_FEATURE_ID];
  // Every hosted org holds the monthly feature (the free plan is attached at
  // customer creation), so its absence is a broken read, not an empty wallet.
  if (!monthly) {
    throw new AppError(
      "INTERNAL_ERROR",
      `billing returned no ${AUTUMN_SEO_DATA_BALANCE_FEATURE_ID} balance for ${customerId}`,
    );
  }
  // The top-up balance doesn't exist until a first top-up.
  const topup =
    account.balances[AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]?.remaining ?? 0;
  const budget = account.autoTopUps[AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID];
  const topupBudgetReached = Boolean(
    budget?.enabled &&
    budget.budget &&
    topup > 0 &&
    budget.budget.used >= budget.budget.limit,
  );
  return {
    monthlyRemaining: monthly.remaining,
    topupRemaining: topupBudgetReached ? 0 : topup,
    topupBudgetReached,
  };
}
