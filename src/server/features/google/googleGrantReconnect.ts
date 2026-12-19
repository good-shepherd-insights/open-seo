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

/** Google refused the grant (invalid_grant, or no refresh token): the
 *  connection says so until a new consent or a refresh that works. */
export async function markGoogleGrantReconnect(key: GrantKey) {
  await logFailure("mark", key, async () => {
    const grant = await grantWhere(key);
    if (!grant) return;
    await db
      .insert(googleGrantReconnects)
      .values({
        ...grant.values,
        reconnectRequiredAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  });
}

export async function clearGoogleGrantReconnect(
  key: GrantKey & { accountId: string },
) {
  await logFailure("clear", key, async () => {
    const grant = await grantWhere(key);
    if (grant) await db.delete(googleGrantReconnects).where(grant.where);
  });
}

/** The mark only drives a notice: failing to write it must not fail the
 *  token call or consent around it. */
async function logFailure(
  action: string,
  key: GrantKey,
  write: () => Promise<void>,
) {
  try {
    await write();
  } catch (error) {
    console.error(`google.grant.reconnect_${action}_failed`, {
      providerId: key.providerId,
      error,
    });
  }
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
