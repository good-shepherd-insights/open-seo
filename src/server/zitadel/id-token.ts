import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { ZITADEL_PROVIDER_ID } from "@/shared/zitadel";

/** The person's Zitadel ID token from their last sign-in, if any. */
export async function zitadelIdToken(userId: string) {
  const [row] = await db
    .select({ idToken: account.idToken })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, ZITADEL_PROVIDER_ID),
      ),
    )
    .limit(1);
  return row?.idToken ?? null;
}
