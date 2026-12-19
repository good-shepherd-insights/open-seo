import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { billing } from "@/server/billing-management/client";
import {
  primesAutoReloadOnEnable,
  readAutoReload,
} from "@/server/billing/auto-reload-status";
import { getOrganizationContacts } from "@/server/billing/loops-sync";
import { sendLoopsEvent } from "@/server/email/loops-client";
import { sha256Hex } from "@/server/lib/audit/ids";
import { AppError } from "@/server/lib/errors";
import { captureServerEvent } from "@/server/lib/posthog";
import { runAfterResponse } from "@/server/lib/background";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  AUTO_RELOAD_CARD_FAILURE_REASONS,
  AUTO_RELOAD_DEFAULTS,
  AUTO_RELOAD_THRESHOLD_USD,
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  isAutoReloadBudgetSpent,
  type AutoReloadSettings,
  topUpPlanId,
} from "@/shared/billing";

/**
 * Auto-reload: billing buys top-up credits with the organization's saved card
 * whenever the top-up balance is at or below the threshold, and the
 * organization's monthly budget caps what it spends on top-up credits per
 * billing cycle. Billing enforces both itself: it buys after each deduction
 * or refused hold on the top-up balance, and refuses the hold that would take
 * the cycle's spend past the budget. This module turns them on and off and
 * acts on what billing reports back.
 */

type BillingCaller = Pick<
  EnsuredUserContext,
  "organizationId" | "role" | "userId"
>;
// What a first reload's charge is keyed by, so a double click or a retry
// within the hour never charges the card twice.
const RELOAD_KEY_WINDOW_MS = 60 * 60 * 1000;

const usdToCredits = (usd: number) => usd * AUTUMN_SEO_DATA_CREDITS_PER_USD;

export async function setOrganizationAutoReload(
  caller: BillingCaller,
  input: { enabled: false } | ({ enabled: true } & AutoReloadSettings),
) {
  requireOrgPermission(caller, { billing: ["manage"] });
  const customerId = caller.organizationId;

  const account = await billing.account(customerId);
  if (!input.enabled) {
    // Billing keeps an amount on a disabled entry too; keeping the saved one
    // means turning it back on restores it. Turning off is never gated: an
    // organization that left the paid plan must still be able to.
    await writeAutoReloadControl(caller, {
      ...(readAutoReload(account) ?? AUTO_RELOAD_DEFAULTS),
      enabled: false,
    });
    await captureSaved(caller, { enabled: false });
    return;
  }

  // A reload is a card charge without a checkout, so there has to be a card.
  // Starter and a plan granted by hand may not have one.
  if (!account.hasPaymentMethod) {
    throw new AppError(
      "PAYMENT_METHOD_REQUIRED",
      `No payment method on file for ${customerId}`,
    );
  }
  // Billing keeps the cycle's top-up spend while auto-reload is off, so a
  // budget the spend already reaches would pause the credits at once, and
  // the first reload below would buy credits that cannot be used. The page
  // says so before the click; this is the backstop.
  const current = readAutoReload(account);
  if (
    current &&
    current.spentUsd > 0 &&
    isAutoReloadBudgetSpent(current.spentUsd, input.monthlyLimitUsd)
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      `This cycle's top-up spend is $${current.spentUsd}; the budget must leave room above it`,
    );
  }

  // Buying the first reload here (see primesAutoReloadOnEnable for when)
  // gives billing a purchase to price from, leaves the balance above the
  // threshold so billing's own enable-time purchase is skipped, and gives the
  // customer credits at once instead of after a failed call. The purchase
  // lands before the control is written.
  const primed = primesAutoReloadOnEnable(account);
  if (primed) {
    await buyFirstReload(
      caller,
      input.amountUsd,
      AUTUMN_PAID_PLAN_FEATURE_ID in account.flags,
    );
  }

  await writeAutoReloadControl(caller, { ...input, enabled: true });
  await captureSaved(caller, { ...input, primed });
}

async function buyFirstReload(
  caller: BillingCaller,
  amountUsd: number,
  onPlan: boolean,
) {
  const plan = topUpPlanId(onPlan);
  const quantity = usdToCredits(amountUsd);
  const window = Math.floor(Date.now() / RELOAD_KEY_WINDOW_MS);
  const result = await billing.purchase(caller, {
    id: `reload_${await sha256Hex(`${caller.organizationId}:${plan}:${quantity}:${window}`)}`,
    plan,
    quantities: { [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: quantity },
  });
  if (result.state === "charged") return;
  // No answer is not no charge: the generic "please try again" would invite
  // a second one, so the message sends them to the balance first.
  if (result.state === "uncertain") {
    console.error("[billing] first auto-reload purchase got no answer", {
      organizationId: caller.organizationId,
    });
    throw new AppError(
      "PAYMENT_ACTION_REQUIRED",
      "The first reload's charge got no answer; check the balance before trying again.",
    );
  }
  // The same reload, keyed to this hour, was refused before: billing answers
  // that again without charging, so only the next hour's key tries anew.
  if (!result.code) {
    throw new AppError(
      "PAYMENT_ACTION_REQUIRED",
      "This reload was just refused; check the card, then try again in an hour.",
    );
  }
  // The bank wants a confirmation or more time: the card itself may be fine,
  // and the charge may still land, so the message must not ask for a retry.
  const bankNeedsTime =
    result.code === "3ds_required" || result.code === "payment_processing";
  throw new AppError(
    bankNeedsTime ? "PAYMENT_ACTION_REQUIRED" : "PAYMENT_METHOD_REQUIRED",
    `First auto-reload purchase needs ${result.code}: ${result.reason}`,
  );
}

/** Turns auto-reload off for a customer whose paid plan ended, so a canceled
 *  subscription stops the card charges with it. They can turn it back on.
 *  Called from the billing.updated sync. */
export async function disableAutoReloadIfUnpaid(customerId: string) {
  const account = await billing.account(customerId);
  const current = readAutoReload(account);
  if (!current?.enabled || AUTUMN_PAID_PLAN_FEATURE_ID in account.flags) return;
  await billing.autoTopUpOff(
    customerId,
    AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  );
  await captureServerEvent({
    distinctId: customerId,
    event: "billing:auto_reload_disabled_on_downgrade",
    organizationId: customerId,
  });
}

function writeAutoReloadControl(
  caller: BillingCaller,
  settings: AutoReloadSettings & { enabled: boolean },
) {
  return billing.setAutoTopUp(caller, {
    feature: AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
    enabled: settings.enabled,
    threshold: usdToCredits(AUTO_RELOAD_THRESHOLD_USD),
    quantity: usdToCredits(settings.amountUsd),
    // A backstop on the card only; the budget is what bounds reloads. The
    // purchase window is a rolling month that can span two billing cycles,
    // so this is twice the reloads a cycle's budget can need, plus the one
    // that can land as it is reached.
    maxPurchasesPerMonth:
      2 * Math.ceil(settings.monthlyLimitUsd / settings.amountUsd) + 1,
    // Billing's hard cap on top-up credits spent per billing cycle. Off with
    // auto-reload: credits bought by hand alone are not budgeted. Saving
    // with it on clears a past failure notice.
    budget: usdToCredits(settings.monthlyLimitUsd),
  });
}

function captureSaved(
  caller: BillingCaller,
  properties: Record<string, unknown>,
) {
  return runAfterResponse(
    captureServerEvent({
      distinctId: caller.userId,
      event: "billing:auto_reload_saved",
      organizationId: caller.organizationId,
      properties,
    }),
  );
}

/** Acts on what billing reports about an organization's reloads (it keeps
 *  the notice the billing page shows): analytics, and an email to the people
 *  who can fix the card. */
export async function handleAutoReloadEvent(event: {
  organizationId: string;
  ok: boolean;
  reason: string | null;
}) {
  const { organizationId, ok } = event;
  if (ok) {
    await captureServerEvent({
      distinctId: organizationId,
      event: "billing:auto_reload_succeeded",
      organizationId,
    });
    return;
  }
  const reason = event.reason ?? "unknown";
  await captureServerEvent({
    distinctId: organizationId,
    event: "billing:auto_reload_failed",
    organizationId,
    properties: { reason },
  });
  if (reason === "purchase_limit_reached") {
    // The backstop on reload count, which the budget keeps out of reach.
    // Reportable, but nothing the customer can fix.
    console.error("[billing] auto-reload hit its purchase backstop", {
      organizationId,
    });
    return;
  }
  // Only card problems are the customer's to fix.
  if (!AUTO_RELOAD_CARD_FAILURE_REASONS.has(reason)) {
    console.error("[billing] auto-reload failed", { organizationId, reason });
    return;
  }
  await emailAutoReloadFailed(organizationId, reason);
}

/** Loops event to the members who can change the card. One email per person
 *  per day: billing retries a declining card until it pauses reloads, and
 *  each attempt sends a webhook. */
async function emailAutoReloadFailed(organizationId: string, reason: string) {
  const apiKey = await getOptionalEnvValue("LOOPS_API_KEY");
  if (!apiKey) return;
  const day = new Date().toISOString().slice(0, 10);
  for (const contact of await getOrganizationContacts(organizationId)) {
    if (!hasOrgPermission(contact.role, { billing: ["manage"] })) continue;
    await sendLoopsEvent({
      apiKey,
      idempotencyKey: `auto_reload_failed:${await sha256Hex(
        `${organizationId}:${contact.userId}:${day}`,
      )}`,
      payload: {
        email: contact.email,
        userId: contact.userId,
        eventName: "auto_reload_failed",
        eventProperties: { reason },
      },
      logContext: { action: "auto-reload-failed", organizationId },
    });
  }
}
