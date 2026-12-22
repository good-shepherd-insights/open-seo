import {
  AUTUMN_MANAGED_ACCESS_FEATURE_ID,
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  autumnSeoDataCreditsToUsd,
  type PlanStatus,
  AUTUMN_SAM_ADDON_PLAN_ID,
  AUTUMN_STARTER_OFFER_PLAN_ID,
} from "@/shared/billing";
import { billing } from "@/server/billing-management/client";
import {
  primesAutoReloadOnEnable,
  readAutoReload,
  type AutoReloadStatus,
} from "@/server/billing/auto-reload-status";
import type { BillingCustomerContext } from "@/server/billing/subscription";

/** The organization's plan and credits, as the billing screens show them. */
type BillingAccount = {
  planStatus: PlanStatus;
  /** The plan that granted the paid entitlement. Null on the free plan and
   *  for paid access granted by hand. */
  paidPlanId: string | null;
  /** The paid plan's display name; its ID when billing has no subscription
   *  to name it from. */
  paidPlanName: string | null;
  /** What the paid plan grants each month, in USD. 0 on the free plan. */
  monthlyCreditsUsd: number;
  monthlyRemainingUsd: number;
  topUpRemainingUsd: number;
  hasManagedAccess: boolean;
  isPastDue: boolean;
  /** When the monthly credits refill, in epoch ms. Null for the free plan's
   *  one-time credits and for a paid plan canceled at period end, which ends
   *  then instead of refilling. */
  monthlyRefillsAt: number | null;
  /** Stripe emails a receipt for each paid invoice. */
  invoiceEmailsEnabled: boolean;
  /** Automatic top-up purchases. Null when never set up. */
  autoReload: AutoReloadStatus | null;
  /** Whether turning auto-reload on charges the card for the first reload
   *  at once; the page says so on the button. */
  autoReloadPrimesOnEnable: boolean;
  /** Subscribes to the SAM add-on. */
  hasSamAddon: boolean;
  /** May still buy the one-time starting credits. */
  starterOfferOpen: boolean;
};

/** The starting credits are for new accounts, once, and never on a paid plan. */
export const starterOfferOpen = (
  account: Awaited<ReturnType<typeof billing.account>>,
) =>
  !account.purchases.includes(AUTUMN_STARTER_OFFER_PLAN_ID) &&
  !(AUTUMN_PAID_PLAN_FEATURE_ID in account.flags);

export async function getOrganizationBillingAccount(
  context: BillingCustomerContext,
): Promise<BillingAccount> {
  const account = await billing.account(context.organizationId);
  const paidPlanId = account.flags[AUTUMN_PAID_PLAN_FEATURE_ID]?.plan ?? null;
  const paidPlan = account.plans.find((p) => p.id === paidPlanId);
  const monthly = account.balances[AUTUMN_SEO_DATA_BALANCE_FEATURE_ID];
  const topUp = account.balances[AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID];

  return {
    // Billing names the plan that granted `paid_plan`, so every plan
    // configured to grant it counts as paid without listing plan IDs here.
    planStatus: AUTUMN_PAID_PLAN_FEATURE_ID in account.flags ? "paid" : "free",
    paidPlanId,
    paidPlanName: paidPlan?.name ?? paidPlanId,
    // The plan's own grant: after an upgrade the balance also holds the
    // credits left from the old plan until the next refill.
    monthlyCreditsUsd: autumnSeoDataCreditsToUsd(
      (paidPlanId && monthly?.grants[paidPlanId]) || 0,
    ),
    monthlyRemainingUsd: autumnSeoDataCreditsToUsd(monthly?.remaining ?? 0),
    topUpRemainingUsd: autumnSeoDataCreditsToUsd(topUp?.remaining ?? 0),
    hasManagedAccess: AUTUMN_MANAGED_ACCESS_FEATURE_ID in account.flags,
    isPastDue: account.plans.some((p) => p.pastDue),
    monthlyRefillsAt: paidPlan?.canceledAt ? null : (monthly?.resetsAt ?? null),
    invoiceEmailsEnabled: account.receipts,
    autoReload: readAutoReload(account),
    autoReloadPrimesOnEnable: primesAutoReloadOnEnable(account),
    hasSamAddon: account.plans.some((p) => p.id === AUTUMN_SAM_ADDON_PLAN_ID),
    starterOfferOpen: starterOfferOpen(account),
  };
}
