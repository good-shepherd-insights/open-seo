import {
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";
import { billing } from "@/server/billing-management/client";
import {
  getOrCreateOrganizationCustomer,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import { sendCreditsExhaustedEvent } from "@/server/email/onboarding-drip";
import { runAfterResponse } from "@/server/lib/background";
import { AppError } from "@/server/lib/errors";
import { captureServerEvent } from "@/server/lib/posthog";

// Credit holds behind charge(): where a quote is held, and how a hold
// is confirmed or released. Only charge/index.ts uses this file.

// A hold outlives the work it covers; an orphaned hold (isolate death between
// hold and finalize) releases at this TTL with no deduction.
const HOLD_TTL_MS = 30 * 60_000;

export type UsageCreditHold = {
  lockId: string;
  featureId:
    | typeof AUTUMN_SEO_DATA_BALANCE_FEATURE_ID
    | typeof AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID;
  credits: number;
};

/**
 * Atomically holds `credits` on one balance. Billing refuses the hold
 * (allowed: false) when the balance is short, so concurrent charges cannot
 * all pass on the same reading. Billing retries a broken read with the same
 * lock and answers a repeat of a hold that landed as allowed.
 */
async function holdCredits(
  customerId: string,
  featureId: UsageCreditHold["featureId"],
  credits: number,
  properties: Record<string, unknown>,
  ttlMs: number,
) {
  const hold: UsageCreditHold = {
    lockId: `charge_${crypto.randomUUID()}`,
    featureId,
    credits,
  };
  const result = await billing.hold({
    id: hold.lockId,
    organizationId: customerId,
    feature: featureId,
    amount: credits,
    ttlSeconds: Math.ceil(ttlMs / 1000),
    properties: usageProperties(properties),
  });
  return {
    hold,
    allowed: result.allowed,
    remaining: Math.max(0, result.remaining ?? 0),
  };
}

/** The usage record's fields, as billing stores them: strings and numbers. */
const usageProperties = (properties: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(properties).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === "string" || typeof entry[1] === "number",
    ),
  );

/**
 * Holds `credits` on monthly `usage_credits`, else what monthly has and the
 * rest on `topup_credits`. Refused, it releases any partial hold, sends the
 * refusal event and the credits-exhausted email, and throws
 * INSUFFICIENT_CREDITS. A top-up balance that covers its part and still
 * refuses is the monthly auto-reload budget (the billing budget), so the
 * error says so and no email goes: the credits are there, only held back.
 */
export async function holdQuote(args: {
  customer: BillingCustomerContext;
  action: string;
  credits: number;
  ttlMs?: number;
  properties: Record<string, unknown>;
}): Promise<UsageCreditHold[]> {
  const { customer, credits, properties, ttlMs = HOLD_TTL_MS } = args;
  const { id } = await getOrCreateOrganizationCustomer(customer);
  const hold = (featureId: UsageCreditHold["featureId"], amount: number) =>
    holdCredits(id, featureId, amount, properties, ttlMs);

  const holds: UsageCreditHold[] = [];
  let monthlyRemaining = 0;
  let topupRemaining = 0;
  let topupNeed = credits;
  try {
    const monthly = await hold(AUTUMN_SEO_DATA_BALANCE_FEATURE_ID, credits);
    if (monthly.allowed) return [monthly.hold];
    monthlyRemaining = monthly.remaining;
    if (monthlyRemaining > 0) {
      const part = await hold(
        AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
        monthlyRemaining,
      );
      // A refusal here means the balance moved since the read.
      if (part.allowed) holds.push(part.hold);
    }
    topupNeed = credits - (holds[0]?.credits ?? 0);
    const topup = await hold(
      AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
      topupNeed,
    );
    if (topup.allowed) return [...holds, topup.hold];
    topupRemaining = topup.remaining;
  } catch (error) {
    await releaseHolds(holds, properties);
    throw error;
  }
  await releaseHolds(holds, properties);

  // The budget's headroom is not in the response, so it is not retried smaller.
  const budgetReached = topupRemaining >= topupNeed;
  await runAfterResponse(
    captureServerEvent({
      distinctId: customer.userId,
      event: "usage:credits_gate_refused",
      organizationId: customer.organizationId,
      properties: {
        project_id: customer.projectId,
        reason: budgetReached
          ? "monthly_budget_reached"
          : "estimate_exceeds_balance",
        action: args.action,
        credit_feature: properties.creditFeature,
        estimated_credits: credits,
        monthly_remaining: monthlyRemaining,
        topup_remaining: topupRemaining,
      },
    }),
  );
  // Most users are refused while they still have a few credits left, so this,
  // not a zero-balance gate, is where most of them run out.
  if (!budgetReached) await sendCreditsExhaustedEvent(customer);
  throw new AppError(
    "INSUFFICIENT_CREDITS",
    budgetReached
      ? "The organization has hit its monthly auto-reload budget, so its top-up credits are paused until the owner raises it or the billing cycle resets."
      : undefined,
  );
}

async function releaseHolds(
  holds: UsageCreditHold[],
  properties: Record<string, unknown>,
) {
  await Promise.all(holds.map((hold) => finalizeHold(hold, 0, properties)));
}

/**
 * Confirms `credits` against a hold (billing deducts that and returns the
 * rest), or releases it when `credits` is 0. `landed: false` means the deduction
 * may be lost: the hold had expired, or billing could not be reached.
 */
export async function finalizeHold(
  hold: UsageCreditHold,
  credits: number,
  properties: Record<string, unknown>,
): Promise<{ landed: boolean; error?: unknown }> {
  const settle = () =>
    billing.settle(hold.lockId, credits, usageProperties(properties));
  try {
    // Once more on a failure: billing settles a hold once however often it
    // is asked, and an unsettled hold expires with nothing deducted.
    const { settled } = await settle().catch(settle);
    return { landed: settled };
  } catch (error) {
    return { landed: false, error };
  }
}
