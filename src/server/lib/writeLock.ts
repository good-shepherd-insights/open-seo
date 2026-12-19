import { eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { writeLocks } from "@/db/schema";

/**
 * Takes the lock with one conditional upsert: it only succeeds when the lock
 * is free or expired, so two racing requests cannot both win. True when taken.
 */
async function take(input: {
  key: string;
  projectId: string;
  until: Date;
  now: Date;
}): Promise<boolean> {
  const lockedUntil = input.until.toISOString();
  const taken = await db
    .insert(writeLocks)
    .values({ key: input.key, projectId: input.projectId, lockedUntil })
    .onConflictDoUpdate({
      target: writeLocks.key,
      // Also fills project_id on a lock carried over without one.
      set: { projectId: input.projectId, lockedUntil },
      setWhere: lt(writeLocks.lockedUntil, input.now.toISOString()),
    })
    .returning({ key: writeLocks.key });
  return taken.length > 0;
}

/** Moves the lock's end: now to free it, later to hold it longer. */
async function setUntil(key: string, until: Date): Promise<void> {
  await db
    .update(writeLocks)
    .set({ lockedUntil: until.toISOString() })
    .where(eq(writeLocks.key, key));
}

export const WriteLock = { take, setUntil };
