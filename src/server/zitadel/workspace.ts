import { and, eq } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { decodeJwt } from "jose";
import { z } from "zod";
import { db } from "@/db";
import { account, member, zitadelOrganizations } from "@/db/schema";
import { assertCanAddMember } from "@/server/billing/plan-limits";
import { linkBilling } from "@/server/billing-management/client";
import { AuthRepository } from "@/server/auth/repositories/AuthRepository";
import { AppError } from "@/server/lib/errors";
import { PRODUCT_NAME } from "@/shared/branding";
import { CURRENT_TERMS_VERSION } from "@/shared/terms";
import { ZITADEL_ORG_CLAIM, ZITADEL_PROVIDER_ID } from "@/shared/zitadel";

const ORG_ID = ZITADEL_ORG_CLAIM;
const ORG_NAME = "urn:zitadel:iam:user:resourceowner:name";
const ROLES = "urn:zitadel:iam:org:project:roles";
// Waypoint's organization roles, strongest first. The Zitadel project grants
// the same keys.
const ROLES_BY_RANK = ["owner", "admin", "member"] as const;

const claimsSchema = z.object({
  sub: z.string().min(1),
  // Zitadel verifies the address; an unverified one is refused.
  email: z.string().min(1),
  email_verified: z.literal(true),
  name: z.string().optional(),
  picture: z.string().optional(),
  [ORG_ID]: z.string().min(1),
  [ORG_NAME]: z.string().optional(),
  // { role: { orgId: orgDomain } }
  [ROLES]: z.record(z.string(), z.record(z.string(), z.string())).default({}),
});

/**
 * The person and their company from verified ID token claims, with their
 * strongest Waypoint role there: null when their company hasn't given them
 * one (no Waypoint grant, or none for them). Roles granted in another
 * organization do not count. Null without a verified email and a company.
 */
export function readWorkspace(claims: unknown) {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) return null;
  const orgId = parsed.data[ORG_ID];
  const roles = parsed.data[ROLES];
  const role =
    ROLES_BY_RANK.find((key) => roles[key]?.[orgId] !== undefined) ?? null;
  return { ...parsed.data, orgId, orgName: parsed.data[ORG_NAME], role };
}

export type ZitadelApi = {
  createOrganization: (body: {
    name: string;
    slug: string;
    userId: string;
  }) => Promise<{ id: string }>;
  addMember: (body: {
    userId: string;
    organizationId: string;
    role: (typeof ROLES_BY_RANK)[number];
  }) => Promise<unknown>;
};

const callback = z.object({
  path: z.literal("/oauth2/callback/:providerId"),
  params: z.object({ providerId: z.literal(ZITADEL_PROVIDER_ID) }),
});

/** Whether a hook runs inside the Zitadel sign-in callback. */
export const isZitadelCallback = (ctx: unknown) =>
  callback.safeParse(ctx).success;

/**
 * The terms a new user accepted by signing up. Zitadel's sign-up shows no
 * clickwrap here, so a Zitadel user accepts later from the terms banner.
 */
export const termsAcceptance = (ctx: unknown, now: Date) =>
  isZitadelCallback(ctx)
    ? {}
    : { termsAcceptedVersion: CURRENT_TERMS_VERSION, termsAcceptedAt: now };

const mappedOrganization = async (zitadelOrgId: string) =>
  (
    await db
      .select({ id: zitadelOrganizations.organizationId })
      .from(zitadelOrganizations)
      .where(eq(zitadelOrganizations.zitadelOrgId, zitadelOrgId))
      .limit(1)
  )[0]?.id;

/** Whether the plan has room for one more member. */
async function hasRoom(organizationId: string) {
  try {
    await assertCanAddMember(
      organizationId,
      await AuthRepository.countMembers(organizationId),
    );
    return true;
  } catch (error) {
    if (error instanceof AppError && error.code === "PLAN_LIMIT_REACHED") {
      return false;
    }
    throw error;
  }
}

// Better Auth sends a refusal to the error page only when it has a code.
const refuse = (code: string, message: string) =>
  new APIError("FORBIDDEN", { code, message });

/**
 * Runs as a Zitadel sign-in creates its session: finds (or creates) the
 * Waypoint organization for the person's Zitadel organization, makes their
 * membership match their Zitadel role, and returns it as the active one.
 */
export async function signInZitadelWorkspace(userId: string, api: ZitadelApi) {
  const rows = await db
    .select({ idToken: account.idToken })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, ZITADEL_PROVIDER_ID),
      ),
    )
    .limit(2);
  // Written by this same callback after ./sign-in.ts verified it. Linking is
  // off (zitadelOnly), so a second row means something got around that.
  const idToken = rows.length === 1 ? rows[0]?.idToken : null;
  const workspace = idToken ? readWorkspace(decodeJwt(idToken)) : null;
  if (!idToken || !workspace) {
    throw refuse("zitadel_identity_invalid", "Sign in again through Zitadel.");
  }
  const { orgId, orgName, role } = workspace;
  // Before any membership is made below: the person's first way in.
  const [anyMembership] = await db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, userId))
    .limit(1);
  if (!role) {
    throw refuse(
      "zitadel_no_role",
      `Your company hasn't given you ${PRODUCT_NAME} access.`,
    );
  }

  let organizationId = await mappedOrganization(orgId);
  if (!organizationId) {
    if (role !== "owner") {
      throw refuse(
        "zitadel_owner_first",
        "Ask your company's owner to sign in first.",
      );
    }
    // The slug means nothing: the mapping row is the only join key.
    const created = await api.createOrganization({
      name: orgName || PRODUCT_NAME,
      slug: crypto.randomUUID(),
      userId,
    });
    await db
      .insert(zitadelOrganizations)
      .values({ zitadelOrgId: orgId, organizationId: created.id })
      .onConflictDoNothing();
    // shortcut: two owners signing in at once for a new company leave the
    // loser owning a second, unmapped organization; fine at sign-up rates.
    organizationId = (await mappedOrganization(orgId)) ?? created.id;
  }
  // Billing bills the Zitadel organization only once a person of it has
  // signed in; repeating it is a no-op there.
  try {
    await linkBilling(idToken);
  } catch (error) {
    console.error("[zitadel] billing link failed", error);
    throw refuse(
      "billing_unavailable",
      "Billing is unavailable. Try again shortly.",
    );
  }

  const current = await AuthRepository.getMembership(userId, organizationId);
  if (!current) {
    if (!(await hasRoom(organizationId))) {
      throw refuse("plan_limit_reached", "Your company's plan is full.");
    }
    await api.addMember({ userId, organizationId, role });
  } else if (current.role !== role) {
    await db
      .update(member)
      .set({ role })
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, organizationId),
        ),
      );
  }
  // shortcut: someone removed from every company and later added back counts
  // as new again; record first access in its own column if that matters.
  return { organizationId, firstAccess: !anyMembership };
}
