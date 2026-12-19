import { normalizeAuthRedirect } from "@/lib/auth-redirect";
import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { billing } from "@/server/billing-management/client";
import { customerHasPaidPlan } from "@/server/billing/subscription";
import { AppError } from "@/server/lib/errors";
import {
  AUTUMN_SAM_ADDON_PLAN_ID,
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  AUTUMN_STARTER_OFFER_PLAN_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  BILLING_ROUTE,
  SUBSCRIBE_ROUTE,
  topUpPlanId,
  type CheckoutPlanId,
} from "@/shared/billing";

type BillingCaller = Pick<
  EnsuredUserContext,
  "organizationId" | "role" | "userId"
>;

// Billing returns a link instead of billing: Stripe Checkout, or the
// provider's confirmation page for a customer who already subscribes. Nothing
// is charged until the customer confirms there, which is what makes it safe
// to create these links before the click. Business details, and keeping the
// card on one-time purchases, are billing's config for each plan.
async function createCheckoutUrl(
  caller: BillingCaller,
  params: Parameters<typeof billing.checkout>[1],
) {
  requireOrgPermission(caller, { billing: ["manage"] });
  return (await billing.checkout(caller, params)).url;
}

export async function createPlanCheckoutUrl(
  caller: BillingCaller,
  args: { planId: CheckoutPlanId; redirectTo: string; origin: string },
) {
  // A paying organization changes tiers through upgradeOrganizationPlan,
  // whose terms are priced by credits; a checkout here would apply the
  // provider's default proration.
  if (await customerHasPaidPlan(caller.organizationId)) {
    throw new AppError(
      "VALIDATION_ERROR",
      `${caller.organizationId} already pays for a plan`,
    );
  }

  // /subscribe waits for billing to show the new plan, then forwards to
  // redirectTo.
  const successUrl = new URL(SUBSCRIBE_ROUTE, args.origin);
  successUrl.searchParams.set("checkout", "success");
  successUrl.searchParams.set(
    "redirect",
    normalizeAuthRedirect(args.redirectTo),
  );

  return createCheckoutUrl(caller, {
    plan: args.planId,
    successUrl: successUrl.href,
  });
}

export async function createTopUpCheckoutUrl(
  caller: BillingCaller,
  args: { amountUsd: number; origin: string },
) {
  // Plan holders buy packs at the Plan's discounts; Free pays face value.
  const onPlan = await customerHasPaidPlan(caller.organizationId);
  return createCheckoutUrl(caller, {
    plan: topUpPlanId(onPlan),
    successUrl: new URL(BILLING_ROUTE, args.origin).href,
    quantities: {
      [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]:
        args.amountUsd * AUTUMN_SEO_DATA_CREDITS_PER_USD,
    },
  });
}

/**
 * The SAM add-on, for Free and Plan organizations alike. Bought from a card's
 * Analyze with SAM, `returnTo` is that page with the card in `samCard`: both
 * ways back land there, and a purchase adds `samStart` so the card's analysis
 * starts. Without it, Stripe returns to the billing page.
 */
export function createSamAddonCheckoutUrl(
  caller: BillingCaller,
  args: { origin: string; returnTo?: string },
) {
  if (!args.returnTo) {
    return createCheckoutUrl(caller, {
      plan: AUTUMN_SAM_ADDON_PLAN_ID,
      // The billing page reads `bought` and says what SAM adds.
      successUrl: new URL(`${BILLING_ROUTE}?bought=sam`, args.origin).href,
    });
  }
  // A relative path on this app only: anything else becomes "/".
  const back = new URL(normalizeAuthRedirect(args.returnTo), args.origin);
  if (back.origin !== new URL(args.origin).origin) {
    throw new AppError("VALIDATION_ERROR", "Invalid return path");
  }
  const success = new URL(back);
  success.searchParams.set("bought", "sam");
  success.searchParams.set("samStart", "1");
  return createCheckoutUrl(caller, {
    plan: AUTUMN_SAM_ADDON_PLAN_ID,
    successUrl: success.href,
    cancelUrl: back.href,
  });
}

/**
 * Onboarding's starting credits: $1 once, for a new Free account that hasn't
 * bought them. Stripe returns to the onboarding step that offered them.
 */
export async function createStarterOfferCheckoutUrl(
  caller: BillingCaller,
  args: { returnTo: string; origin: string },
) {
  const account = await billing.account(caller.organizationId);
  if (
    account.purchases.includes(AUTUMN_STARTER_OFFER_PLAN_ID) ||
    AUTUMN_PAID_PLAN_FEATURE_ID in account.flags
  )
    throw new AppError(
      "VALIDATION_ERROR",
      "The $5 starting credits are for new accounts, once.",
    );
  const back = (credits: string) => {
    const url = new URL(normalizeAuthRedirect(args.returnTo), args.origin);
    url.searchParams.set("credits", credits);
    return url.href;
  };
  return createCheckoutUrl(caller, {
    plan: AUTUMN_STARTER_OFFER_PLAN_ID,
    successUrl: back("paid"),
    cancelUrl: back("canceled"),
  });
}

export async function createBillingPortalUrl(
  caller: BillingCaller,
  args: { returnTo: string; origin: string },
) {
  requireOrgPermission(caller, { billing: ["manage"] });
  const { url } = await billing.portal(
    caller,
    new URL(normalizeAuthRedirect(args.returnTo), args.origin).href,
  );
  return url;
}
