import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  account,
  apikey,
  member,
  session,
  zitadelGrants,
  zitadelOrganizations,
} from "@/db/schema";
import { ZITADEL_PROVIDER_ID } from "@/shared/zitadel";

// Zitadel's own limit for a signed call's age (pkg/actions/signing.go).
const MAX_AGE_SECONDS = 300;
const SECOND = 1000;

/**
 * Zitadel's Actions v2 signature: `t=<unix>,v1=<hex>` where v1 is
 * HMAC-SHA256 of `<t>.<body>` (pkg/actions/signing.go).
 */
export async function isSigned(
  body: string,
  header: string | null,
  signingKey: string,
  now = Date.now(),
) {
  const parts = (header ?? "").split(",").map((part) => part.split("="));
  const t = Number(parts.find(([name]) => name === "t")?.[1]);
  if (!Number.isInteger(t) || Math.abs(now / SECOND - t) > MAX_AGE_SECONDS) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = new TextEncoder().encode(`${t}.${body}`);
  for (const [name, hex] of parts) {
    const signature = name === "v1" && hex?.match(/^(?:[0-9a-f]{2})+$/i);
    if (!signature) continue;
    const bytes = Uint8Array.from(signature[0].match(/../g) ?? [], (byte) =>
      parseInt(byte, 16),
    );
    // crypto.subtle.verify compares in constant time.
    if (await crypto.subtle.verify("HMAC", key, bytes, signed)) return true;
  }
  return false;
}

const eventSchema = z.object({
  aggregateID: z.string().min(1),
  event_type: z.string(),
  // JSON, or base64 of it (Zitadel's docs show both).
  event_payload: z.unknown().optional(),
});
const payloadSchema = z.object({
  userId: z.string().optional(),
  projectId: z.string().optional(),
});

// Unreadable is empty: a grant-only event still finds its person.
function readPayload(payload: unknown) {
  try {
    const parsed = payloadSchema.safeParse(
      typeof payload === "string" ? JSON.parse(atob(payload)) : payload,
    );
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

// Events that end access; the next sign-in re-checks the role. Reactivation
// events end nothing: access comes back only through that sign-in.
const USER_EVENTS = new Set([
  "user.deactivated",
  "user.locked",
  "user.removed",
]);
const ORG_EVENTS = new Set(["org.deactivated", "org.removed"]);
const GRANT_PREFIX = "user.grant.";
const GRANT_ADDED = "user.grant.added";
const GRANT_REACTIVATED = "user.grant.reactivated";
const GRANT_GONE = new Set([
  "user.grant.removed",
  "user.grant.cascade.removed",
]);

/**
 * Ends all access of these Waypoint users: sessions, API keys and
 * memberships. Every other credential (MCP OAuth, agent wallets, a cached
 * session cookie) is checked against the member row on each request.
 */
async function revokeUsers(userIds: string[]) {
  if (userIds.length === 0) return;
  await db.delete(session).where(inArray(session.userId, userIds));
  await db.delete(apikey).where(inArray(apikey.referenceId, userIds));
  await db.delete(member).where(inArray(member.userId, userIds));
}

async function revoke(zitadelUserId: string) {
  const users = await db
    .select({ id: account.userId })
    .from(account)
    .where(
      and(
        eq(account.providerId, ZITADEL_PROVIDER_ID),
        eq(account.accountId, zitadelUserId),
      ),
    );
  await revokeUsers(users.map((user) => user.id));
}

async function revokeCompany(zitadelOrgId: string) {
  const people = await db
    .select({ id: member.userId })
    .from(member)
    .innerJoin(
      zitadelOrganizations,
      eq(zitadelOrganizations.organizationId, member.organizationId),
    )
    .where(eq(zitadelOrganizations.zitadelOrgId, zitadelOrgId));
  await revokeUsers(people.map((person) => person.id));
}

/**
 * Handles one Zitadel event for Waypoint's project. Grant events that name
 * only the grant (deactivated, cascade.*) find the person through
 * zitadel_grants.
 */
export async function onZitadelEvent(raw: unknown, projectId: string) {
  const event = eventSchema.parse(raw);
  const type = event.event_type;
  if (USER_EVENTS.has(type)) return revoke(event.aggregateID);
  if (ORG_EVENTS.has(type)) return revokeCompany(event.aggregateID);
  if (!type.startsWith(GRANT_PREFIX) || type === GRANT_REACTIVATED) return;

  const grantId = event.aggregateID;
  const payload = readPayload(event.event_payload);
  // Another product's grant in the same Zitadel.
  if (payload.projectId && payload.projectId !== projectId) return;
  if (type === GRANT_ADDED) {
    if (!payload.userId) return;
    await db
      .insert(zitadelGrants)
      .values({ grantId, zitadelUserId: payload.userId })
      .onConflictDoNothing();
    return;
  }
  const [known] = await db
    .select({ zitadelUserId: zitadelGrants.zitadelUserId })
    .from(zitadelGrants)
    .where(eq(zitadelGrants.grantId, grantId))
    .limit(1);
  const zitadelUserId = payload.userId ?? known?.zitadelUserId;
  if (!zitadelUserId) {
    // Another product's grant (only Waypoint's are recorded), or one made
    // before events reached us: nobody here to revoke by it.
    return;
  }
  await revoke(zitadelUserId);
  if (GRANT_GONE.has(type)) {
    await db.delete(zitadelGrants).where(eq(zitadelGrants.grantId, grantId));
  }
}

/**
 * Zitadel's Actions v2 target. Only a call signed with the target's key is
 * read; with no key or project set, the route does not exist.
 */
export async function handleZitadelEvent(
  request: Request,
  env: { ZITADEL_EVENTS_SIGNING_KEY?: string; ZITADEL_PROJECT_ID?: string },
) {
  const signingKey = env.ZITADEL_EVENTS_SIGNING_KEY?.trim();
  const projectId = env.ZITADEL_PROJECT_ID?.trim();
  if (!signingKey || !projectId) return new Response(null, { status: 404 });
  const body = await request.text();
  const signature = request.headers.get("zitadel-signature");
  if (!(await isSigned(body, signature, signingKey))) {
    return new Response(null, { status: 401 });
  }
  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!eventSchema.safeParse(event).success) {
    return new Response(null, { status: 400 });
  }
  await onZitadelEvent(event, projectId);
  return new Response(null, { status: 200 });
}
