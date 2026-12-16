import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, googleGrantReconnects } from "@/db/schema";

type GrantKey = {
  userId: string;
  providerId: string;
  /** Legacy Search Console connections store none (see below). */
  accountId?: string | null;
};

/** A connection without an account id uses the user's first grant, as
 *  getGoogleAccessToken does. */
async function grantWhere(key: GrantKey) {
  let accountId = key.accountId;
  if (!accountId) {
    const [grant] = await db
      .select({ accountId: account.accountId })
      .from(account)
      .where(
        and(
          eq(account.userId, key.userId),
          eq(account.providerId, key.providerId),
        ),
      )
      .limit(1);
    if (!grant) return null;
    accountId = grant.accountId;
  }
  return {
    values: { userId: key.userId, providerId: key.providerId, accountId },
    where: and(
      eq(googleGrantReconnects.userId, key.userId),
      eq(googleGrantReconnects.providerId, key.providerId),
      eq(googleGrantReconnects.accountId, accountId),
    ),
  };
}

/** Google refused the grant: the connection says so until a new consent. */
export async function markGoogleGrantReconnect(key: GrantKey) {
  try {
    const grant = await grantWhere(key);
    if (!grant) return;
    await db
      .insert(googleGrantReconnects)
      .values({
        ...grant.values,
        reconnectRequiredAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  } catch (error) {
    // The caller is already failing with Google's refusal; keep that error.
    console.error("google.grant.reconnect_mark_failed", {
      providerId: key.providerId,
      error,
    });
  }
}

export async function clearGoogleGrantReconnect(
  key: GrantKey & { accountId: string },
) {
  const grant = await grantWhere(key);
  if (grant) await db.delete(googleGrantReconnects).where(grant.where);
}

export async function googleGrantNeedsReconnect(
  key: GrantKey,
): Promise<boolean> {
  const grant = await grantWhere(key);
  if (!grant) return false;
  const [row] = await db
    .select({ at: googleGrantReconnects.reconnectRequiredAt })
    .from(googleGrantReconnects)
    .where(grant.where)
    .limit(1);
  return Boolean(row);
}
