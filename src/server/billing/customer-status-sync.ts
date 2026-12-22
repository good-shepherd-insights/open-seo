import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { billingCustomerStatus } from "@/db/schema";
import { billing } from "@/server/billing-management/client";
import { disableAutoReloadIfUnpaid } from "@/server/billing/auto-reload";
import { captureMetaPurchase } from "@/server/referrals/meta";
import {
  deriveBillingCustomerStatusSnapshot,
  storedBillingAccount,
  type BillingCustomerStatusSnapshot,
} from "./customer-status-model";
import { deriveBillingLifecycleEvents } from "./lifecycle-events";
import { syncBillingStatusToLoops } from "./loops-sync";

/** Billing said the organization's account changed: store what it is now,
 *  and send the lifecycle emails the change calls for. */
export async function syncBillingCustomerStatus(customerId: string) {
  const snapshot = deriveBillingCustomerStatusSnapshot(
    customerId,
    await billing.account(customerId),
  );

  // Lifecycle emails are the diff between the last stored customer and this
  // one. Loops is called before the row is written: an outage fails the
  // event, billing retries, and the same diff produces the same idempotency
  // keys.
  //
  // No stored row means no emails. Every new organization gets a row on its
  // first webhook (the free plan auto-enables at signup, before anyone can
  // pay), so a missing row is a customer from before the table existed, whose
  // next renewal or top-up must not read as a new subscription.
  const { previous, paidPlanId } = await getStoredStatus(customerId);
  // Auto-reload charges the saved card; a plan that ended must not keep it.
  // Before the row is written, so a failed webhook's retry still sees the end.
  // From the column, which a row from before billing-management also has.
  if (paidPlanId && !snapshot.paidPlanId) {
    await disableAutoReloadIfUnpaid(customerId);
  }
  const events = previous
    ? deriveBillingLifecycleEvents(previous, snapshot)
    : [];
  await syncBillingStatusToLoops({
    snapshot,
    events,
    previousSyncedAt: previous?.syncedAt ?? null,
  });

  await upsertBillingCustomerStatus(snapshot);
  // After the write, so a retried webhook (which sees no change) can't
  // report the subscription twice.
  const started = events.find((event) => event.name === "subscription_started");
  if (started) {
    await captureMetaPurchase(customerId, started.planId);
  }
  return snapshot;
}

async function getStoredStatus(organizationId: string) {
  const [row] = await db
    .select({
      paidPlanId: billingCustomerStatus.paidPlanId,
      customerJson: billingCustomerStatus.customerJson,
      syncedAt: billingCustomerStatus.syncedAt,
    })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, organizationId))
    .limit(1);
  const account = row && storedBillingAccount(row.customerJson);
  return {
    paidPlanId: row?.paidPlanId ?? null,
    previous: account
      ? {
          ...deriveBillingCustomerStatusSnapshot(organizationId, account),
          syncedAt: row.syncedAt,
        }
      : null,
  };
}

async function upsertBillingCustomerStatus(
  snapshot: BillingCustomerStatusSnapshot,
) {
  await db
    .insert(billingCustomerStatus)
    .values(snapshot)
    .onConflictDoUpdate({
      target: billingCustomerStatus.organizationId,
      set: {
        isPaying: snapshot.isPaying,
        paidPlanId: snapshot.paidPlanId,
        paidPlanStatus: snapshot.paidPlanStatus,
        customerJson: snapshot.customerJson,
        syncedAt: snapshot.syncedAt,
        updatedAt: sql`(current_timestamp)`,
      },
    });
}
