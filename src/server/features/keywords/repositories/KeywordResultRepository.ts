import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { keywordResults } from "@/db/schema";

/** Keeps a fetched research result; earlier fetches stay as history. */
async function save(input: {
  projectId: string;
  requestKey: string;
  result: unknown;
}) {
  await db.insert(keywordResults).values({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    requestKey: input.requestKey,
    payload: JSON.stringify(input.result),
    fetchedAt: new Date().toISOString(),
  });
}

/** The newest stored result of this request fetched at or after freshAfter. */
async function getLatest(
  projectId: string,
  requestKey: string,
  freshAfter: string,
): Promise<unknown> {
  const [row] = await db
    .select({ payload: keywordResults.payload })
    .from(keywordResults)
    .where(
      and(
        eq(keywordResults.projectId, projectId),
        eq(keywordResults.requestKey, requestKey),
        // Stored times are toISOString(); compare in the same form.
        gte(keywordResults.fetchedAt, new Date(freshAfter).toISOString()),
      ),
    )
    .orderBy(desc(keywordResults.fetchedAt))
    .limit(1);
  return row ? JSON.parse(row.payload) : null;
}

export const KeywordResultRepository = { save, getLatest };
