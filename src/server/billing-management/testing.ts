import type { BillingAccount } from "./schema";

/** An account as billing-management returns it, for tests. */
export const billingAccount = (
  over: Partial<BillingAccount> = {},
): BillingAccount => ({
  plans: [],
  purchases: [],
  flags: {},
  balances: {},
  receipts: true,
  hasPaymentMethod: false,
  autoTopUps: {},
  ...over,
});

export const balance = (remaining: number, granted = remaining) => ({
  granted,
  remaining,
  unlimited: false,
  resetsAt: null,
  grants: {},
});
