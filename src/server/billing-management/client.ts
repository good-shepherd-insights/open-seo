import { eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { decodeJwt } from "jose";
import { z } from "zod";
import { db } from "@/db";
import { zitadelOrganizations } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { getRequiredEnvValue } from "@/server/lib/runtime-env";
import { zitadelIdToken } from "@/server/zitadel/id-token";
import { ZITADEL_ORG_CLAIM } from "@/shared/zitadel";
import { accountSchema } from "./schema";

/**
 * The billing-management service: the only holder of the payment provider's
 * key. Waypoint bills its organizations through it, keyed by their Zitadel
 * organization; calls that move money or change settings carry the signed-in
 * person's Zitadel ID token, from which billing takes the organization.
 */

const trackStateSchema = z.enum(["done", "rejected", "uncertain"]);
const usageEventSchema = z.object({
  id: z.string(),
  at: z.number(),
  feature: z.string(),
  amount: z.number(),
  properties: z.record(z.string(), z.unknown()),
});
export type UsageEvent = z.infer<typeof usageEventSchema>;
const usageTotalsSchema = z.object({
  bins: z.array(
    z.object({
      period: z.number(),
      values: z.record(z.string(), z.number()),
      groups: z.record(z.string(), z.record(z.string(), z.number())),
    }),
  ),
  totals: z.record(z.string(), z.number()),
});
export type UsageTotals = z.infer<typeof usageTotalsSchema>;
const invoicesSchema = z.object({
  invoices: z.array(
    z.object({
      id: z.string(),
      plans: z.array(z.string()),
      number: z.string().nullable(),
      createdAt: z.number(),
      periodStart: z.number().nullable(),
      periodEnd: z.number().nullable(),
      total: z.number(),
      currency: z.string(),
      status: z.string(),
      pdfUrl: z.string().nullable(),
    }),
  ),
  hasMore: z.boolean(),
});
const purchaseSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("charged") }),
  z.object({ state: z.literal("uncertain") }),
  // A repeated purchase id answers its state alone.
  z.object({
    state: z.literal("action_required"),
    code: z.string().optional(),
    reason: z.string().optional(),
  }),
]);
const errorSchema = z.object({ error: z.string() });

type Properties = Record<string, string | number | string[] | undefined>;

async function call<S extends z.ZodType>(
  schema: S,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown } = { method: "GET" },
): Promise<z.infer<S>> {
  if (!env.BILLING) throw new AppError("INTERNAL_ERROR", "No BILLING binding");
  const key = await getRequiredEnvValue("BILLING_API_KEY");
  // A service binding: the host names nothing, only the path is read.
  const res = await env.BILLING.fetch(new URL(path, "https://billing"), {
    method: init.method,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data: unknown = await res.json().catch(() => null);
  if (res.ok) return schema.parse(data);
  const error = errorSchema.safeParse(data).data?.error;
  throw new BillingError(
    res.status,
    error,
    `billing ${path}: ${error ?? res.status}`,
  );
}

// 409 is a conflict the person can resolve (a plan they have, a checkout
// being made), 403 a role billing refused.
// Billing's answer for an organization no sign-in has linked to it.
const NOT_LINKED = "org not linked";
const STATUS_CODES = new Map<number, "FORBIDDEN" | "CONFLICT">([
  [403, "FORBIDDEN"],
  [409, "CONFLICT"],
]);

/** A refusal from billing, keeping its HTTP status. */
class BillingError extends AppError {
  constructor(
    readonly status: number,
    error: string | undefined,
    message: string,
  ) {
    super(
      status >= 500
        ? "UPSTREAM_UNAVAILABLE"
        : error === NOT_LINKED
          ? "BILLING_NOT_LINKED"
          : (STATUS_CODES.get(status) ?? "INTERNAL_ERROR"),
      message,
    );
  }
}

/** The Zitadel organization a Waypoint organization bills as. None for one
 *  no one has signed in to through Zitadel. */
export async function mappedBillingOrg(organizationId: string) {
  const [row] = await db
    .select({ id: zitadelOrganizations.zitadelOrgId })
    .from(zitadelOrganizations)
    .where(eq(zitadelOrganizations.organizationId, organizationId))
    .limit(1);
  return row?.id ?? null;
}

async function billingOrg(organizationId: string) {
  const org = await mappedBillingOrg(organizationId);
  if (!org) {
    throw new AppError(
      "BILLING_NOT_LINKED",
      `${organizationId} has no Zitadel organization to bill`,
    );
  }
  return org;
}

/** The Waypoint organization of a Zitadel one, for events billing sends. */
export async function waypointOrg(zitadelOrgId: string) {
  const [row] = await db
    .select({ id: zitadelOrganizations.organizationId })
    .from(zitadelOrganizations)
    .where(eq(zitadelOrganizations.zitadelOrgId, zitadelOrgId))
    .limit(1);
  return row?.id ?? null;
}

/** The person's Zitadel ID token from their sign-in: billing reads their
 *  organization and role from it. */
async function userToken(userId: string) {
  const token = await zitadelIdToken(userId);
  if (!token) {
    throw new AppError("UNAUTHENTICATED", "Sign in again to manage billing.");
  }
  return token;
}

const enc = encodeURIComponent;
const ok = z.unknown();

/** Lets billing bill the person's organization. Run at every sign-in. */
export const linkBilling = (idToken: string) =>
  call(z.object({ org: z.string() }), "/v1/link", {
    method: "POST",
    body: { token: idToken },
  });

/** Who acts: billing bills the organization in their token, so it must be
 *  the Waypoint organization they act in. */
type Caller = { userId: string; organizationId: string };

async function userCall<S extends z.ZodType>(
  schema: S,
  route: string,
  caller: Caller,
  body: Record<string, unknown> = {},
) {
  const [token, org] = await Promise.all([
    userToken(caller.userId),
    billingOrg(caller.organizationId),
  ]);
  if (decodeJwt(token)[ZITADEL_ORG_CLAIM] !== org) {
    throw new AppError(
      "FORBIDDEN",
      "Billing for this workspace is managed by its own company's owner.",
    );
  }
  try {
    return await call(schema, `/v1/${route}`, {
      method: "POST",
      body: { ...body, token },
    });
  } catch (error) {
    // Only here is a 401 about the person: their Zitadel token expired.
    if (error instanceof BillingError && error.status === 401) {
      throw new AppError("UNAUTHENTICATED", "Sign in again to manage billing.");
    }
    throw error;
  }
}

export const billing = {
  account: async (organizationId: string) =>
    call(accountSchema, `/v1/account/${enc(await billingOrg(organizationId))}`),

  hold: async (args: {
    id: string;
    organizationId: string;
    feature: string;
    amount: number;
    ttlSeconds: number;
    properties: Properties;
  }) =>
    call(
      z.object({ allowed: z.boolean(), remaining: z.number().nullable() }),
      "/v1/holds",
      {
        method: "POST",
        body: {
          id: args.id,
          org: await billingOrg(args.organizationId),
          feature: args.feature,
          amount: args.amount,
          ttlSeconds: args.ttlSeconds,
          properties: args.properties,
        },
      },
    ),

  settle: (holdId: string, amount: number, properties: Properties) =>
    call(
      z.object({ settled: z.boolean() }),
      `/v1/holds/${enc(holdId)}/settle`,
      {
        method: "POST",
        body: { amount, properties },
      },
    ),

  /** Charges a model step's tokens; `id` makes a repeat a no-op. */
  trackTokens: async (args: {
    id: string;
    organizationId: string;
    feature: string;
    model: string;
    tokens: {
      input: number;
      cacheRead: number;
      cacheWrite: number;
      output: number;
      reasoning: number;
    };
    properties: Properties;
  }) => {
    const { results } = await call(
      z.object({
        results: z.array(
          z.object({
            state: z.enum([...trackStateSchema.options, "pending"]),
            remaining: z.number().nullable().optional(),
          }),
        ),
      }),
      "/v1/usage",
      {
        method: "POST",
        body: {
          events: [
            {
              id: args.id,
              org: await billingOrg(args.organizationId),
              feature: args.feature,
              model: args.model,
              tokens: args.tokens,
              properties: args.properties,
            },
          ],
        },
      },
    );
    const [result] = results;
    if (!result) throw new AppError("INTERNAL_ERROR", "billing: no result");
    return result;
  },

  invoices: async (organizationId: string, limit: number) =>
    call(
      invoicesSchema,
      `/v1/invoices/${enc(await billingOrg(organizationId))}?limit=${limit}`,
    ),

  usageEvents: async (
    organizationId: string,
    features: string[],
    range: { start: number; end: number },
    limit: number,
  ) =>
    (
      await call(
        z.object({ events: z.array(usageEventSchema) }),
        `/v1/usage/${enc(await billingOrg(organizationId))}?${new URLSearchParams(
          {
            features: features.join(","),
            start: `${range.start}`,
            end: `${range.end}`,
            limit: `${limit}`,
          },
        )}`,
      )
    ).events,

  usageTotals: async (
    organizationId: string,
    features: string[],
    range: { start: number; end: number },
    timezone: string,
    group?: { by: string; max: number },
  ) =>
    call(
      usageTotalsSchema,
      `/v1/usage-totals/${enc(await billingOrg(organizationId))}?${new URLSearchParams(
        {
          features: features.join(","),
          start: `${range.start}`,
          end: `${range.end}`,
          timezone,
          ...(group ? { groupBy: group.by, maxGroups: `${group.max}` } : {}),
        },
      )}`,
    ),

  /** Waypoint stops billing an organization it erases; billing deletes the
   *  customer once no product bills it. None for an organization that never
   *  signed in through Zitadel. */
  unlink: async (organizationId: string) => {
    const org = await mappedBillingOrg(organizationId);
    if (org) await call(ok, "/v1/unlink", { method: "POST", body: { org } });
  },

  /** Turns an automatic top-up off without a person, as when the plan ended. */
  autoTopUpOff: async (organizationId: string, feature: string) =>
    call(ok, "/v1/auto-top-up/off", {
      method: "POST",
      body: { org: await billingOrg(organizationId), feature },
    }),

  // The person's own calls: billing checks their Zitadel role and organization.
  checkout: (
    caller: Caller,
    body: {
      plan: string;
      successUrl: string;
      cancelUrl?: string;
      quantities?: Record<string, number>;
    },
  ) => userCall(z.object({ url: z.string() }), "checkout", caller, body),
  portal: (caller: Caller, returnUrl: string) =>
    userCall(z.object({ url: z.string() }), "portal", caller, { returnUrl }),
  purchase: (
    caller: Caller,
    body: { id: string; plan: string; quantities: Record<string, number> },
  ) => userCall(purchaseSchema, "purchase", caller, body),
  cancel: (caller: Caller, plan: string) =>
    userCall(ok, "cancel", caller, { plan }),
  setAutoTopUp: (
    caller: Caller,
    body: {
      feature: string;
      enabled: boolean;
      threshold: number;
      quantity: number;
      maxPurchasesPerMonth: number;
      budget: number;
    },
  ) => userCall(ok, "auto-top-up", caller, body),
  setReceipts: (caller: Caller, enabled: boolean) =>
    userCall(ok, "receipts", caller, { enabled }),
};
