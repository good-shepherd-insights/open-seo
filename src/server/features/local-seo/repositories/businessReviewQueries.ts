import { executeInBatches } from "@/db/runBatch";
import { businessReviews } from "@/db/schema";

type Review = typeof businessReviews.$inferInsert;

/**
 * Keeps each review once; a review seen again updates its text, rating and
 * reply. shortcut: a deleted review keeps its row, add removed_at once reviews
 * sync on a schedule.
 */
export async function keepBusinessReviews(reviews: Review[]) {
  await executeInBatches(reviews, (tx, review) =>
    tx
      .insert(businessReviews)
      .values(review)
      .onConflictDoUpdate({
        target: [businessReviews.projectId, businessReviews.reviewId],
        set: {
          rating: review.rating,
          text: review.text,
          ownerAnswer: review.ownerAnswer,
          ownerAnsweredAt: review.ownerAnsweredAt,
          lastSeenAt: review.lastSeenAt,
        },
      }),
  );
}
