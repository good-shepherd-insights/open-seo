import {
  accountSchema,
  type BillingAccount,
} from "@/server/billing-management/schema";
import { AUTUMN_PAID_PLAN_FEATURE_ID } from "@/shared/billing";

export type BillingCustomerStatusSnapshot = {
  organizationId: string;
  isPaying: boolean;
  paidPlanId: string | null;
  paidPlanStatus: string | null;
  // Lifecycle detail read from the paid subscription. Not stored as columns:
  // the previous snapshot is rebuilt from `customerJson`, so these stay
  // derivable without widening the table.
  pastDue: boolean;
  canceledAt: number | null;
  /** Whether the paid plan charges a base price. Null with no paid
   *  subscription to read it from. */
  paidPlanPriced: boolean | null;
  customerJson: string;
  syncedAt: string;
};

export function deriveBillingCustomerStatusSnapshot(
  organizationId: string,
  account: BillingAccount,
): BillingCustomerStatusSnapshot {
  // Billing names the plan that granted `paid_plan`, so every plan configured
  // to grant it counts as paid without listing plan IDs here. A flag with no
  // plan (granted by hand) has no subscription to report on.
  const paidPlanId = account.flags[AUTUMN_PAID_PLAN_FEATURE_ID]?.plan ?? null;
  // Prefer the active row; fall back to any row for the plan so a scheduled
  // state is still recorded.
  const rows = account.plans.filter((p) => p.id === paidPlanId);
  const subscription = rows.find((p) => p.status === "active") ?? rows[0];

  return {
    organizationId,
    isPaying: subscription?.status === "active",
    paidPlanId,
    paidPlanStatus: subscription?.status ?? null,
    pastDue: subscription?.pastDue ?? false,
    canceledAt: subscription?.canceledAt ?? null,
    paidPlanPriced: subscription ? subscription.priced : null,
    // Full account kept verbatim; the next sync diffs against it.
    customerJson: JSON.stringify(account),
    syncedAt: new Date().toISOString(),
  };
}

/** The account a stored row was synced from. Null for a row written before
 *  billing moved to billing-management: it then sends no lifecycle emails,
 *  as for an organization synced for the first time. */
export function storedBillingAccount(customerJson: string) {
  try {
    return accountSchema.safeParse(JSON.parse(customerJson)).data ?? null;
  } catch {
    return null;
  }
}
