import { executeInBatches } from "@/db/runBatch";
import { businessReviews } from "@/db/schema";

type Review = typeof businessReviews.$inferInsert;

/**
 * Adds one row per review per fetch, so edits and owner replies stay on
 * record. A review missing from later fetches has been removed.
 */
export async function keepBusinessReviews(reviews: Review[]) {
  await executeInBatches(reviews, (tx, review) =>
    tx.insert(businessReviews).values(review).onConflictDoNothing(),
  );
}
