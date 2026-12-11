import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { domainResults } from "@/db/schema";

type DomainResultKind = (typeof domainResults.$inferSelect)["kind"];

/** Keeps a fetched result; earlier fetches of the same request stay as history. */
async function save(input: {
  projectId: string;
  kind: DomainResultKind;
  domain: string;
  requestKey: string;
  result: { fetchedAt: string };
}) {
  await db.insert(domainResults).values({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    kind: input.kind,
    domain: input.domain,
    requestKey: input.requestKey,
    payload: JSON.stringify(input.result),
    fetchedAt: input.result.fetchedAt,
  });
}

/** The newest stored result of this request fetched at or after freshAfter. */
async function getLatest(
  projectId: string,
  requestKey: string,
  freshAfter: string,
): Promise<unknown> {
  const [row] = await db
    .select({ payload: domainResults.payload })
    .from(domainResults)
    .where(
      and(
        eq(domainResults.projectId, projectId),
        eq(domainResults.requestKey, requestKey),
        // Stored times are toISOString(); compare in the same form.
        gte(domainResults.fetchedAt, new Date(freshAfter).toISOString()),
      ),
    )
    .orderBy(desc(domainResults.fetchedAt))
    .limit(1);
  return row ? JSON.parse(row.payload) : null;
}

/** Every stored result of this request, oldest first. */
async function listAll(projectId: string, requestKey: string) {
  const rows = await db
    .select({ payload: domainResults.payload })
    .from(domainResults)
    .where(
      and(
        eq(domainResults.projectId, projectId),
        eq(domainResults.requestKey, requestKey),
      ),
    )
    .orderBy(asc(domainResults.fetchedAt));
  return rows.map((row): unknown => JSON.parse(row.payload));
}

/** The newest stored result of any of these requests, of any age. */
async function getNewestOf(projectId: string, requestKeys: string[]) {
  const [row] = await db
    .select({ payload: domainResults.payload })
    .from(domainResults)
    .where(
      and(
        eq(domainResults.projectId, projectId),
        inArray(domainResults.requestKey, requestKeys),
      ),
    )
    .orderBy(desc(domainResults.fetchedAt))
    .limit(1);
  return row ? (JSON.parse(row.payload) as unknown) : null;
}

export const DomainResultRepository = { save, getLatest, listAll, getNewestOf };
