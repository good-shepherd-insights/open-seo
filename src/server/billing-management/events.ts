import { z } from "zod";
import { waypointOrg } from "@/server/billing-management/client";
import { handleAutoReloadEvent } from "@/server/billing/auto-reload";
import { syncBillingCustomerStatus } from "@/server/billing/customer-status-sync";
import { verifySvixSignature } from "@/server/billing/svix";
import { captureServerError } from "@/server/lib/posthog";
import { getRequiredEnvValue } from "@/server/lib/runtime-env";
import { trackDubSalesForOrganization } from "@/server/referrals/dub";
import { AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID } from "@/shared/billing";

export const BILLING_EVENTS_PATH = "/api/billing/events";

// What billing-management tells a product about one of its organizations.
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("account.changed"), org: z.string() }),
  z.object({
    type: z.enum(["top_up.succeeded", "top_up.failed"]),
    org: z.string(),
    feature: z.string(),
    reason: z.string().nullable(),
  }),
]);

/** Billing's signed events (Standard Webhooks). It retries anything but a
 *  2xx, and each handler is safe to repeat: the status sync re-reads the
 *  account, and emails carry idempotency keys. */
export async function handleBillingEventRequest(request: Request) {
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      headers: { Allow: "POST" },
      status: 405,
    });
  }
  const body = await request.text();
  const signed = await verifySvixSignature({
    headers: request.headers,
    payload: body,
    secret: await getRequiredEnvValue("BILLING_WEBHOOK_SECRET"),
  });
  if (!signed)
    return Response.json({ error: "Invalid signature" }, { status: 401 });

  let event;
  try {
    event = eventSchema.parse(JSON.parse(body));
  } catch {
    return Response.json({ error: "Invalid event" }, { status: 400 });
  }
  const organizationId = await waypointOrg(event.org);
  // An organization Waypoint no longer has: nothing to update.
  if (!organizationId) return Response.json({ received: true });

  try {
    if (event.type === "account.changed") {
      await syncBillingCustomerStatus(organizationId);
    } else if (event.feature === AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID) {
      await handleAutoReloadEvent({
        organizationId,
        ok: event.type === "top_up.succeeded",
        reason: event.reason,
      });
    }
  } catch (error) {
    // Outside the server-function middleware, so nothing else reports it.
    console.error(`billing ${event.type} event failed`, organizationId, error);
    await captureServerError(
      error,
      { source: "billing_event", organization_id: organizationId },
      organizationId,
    );
    return Response.json({ error: "Event processing failed" }, { status: 500 });
  }
  // Referral revenue attribution; fire-and-forget inside, never fails this.
  if (event.type === "account.changed") {
    await trackDubSalesForOrganization(organizationId);
  }
  return Response.json({ received: true });
}
