import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { indexnowSettings, indexnowSubmissions } from "@/db/schema";
import {
  INDEXNOW_TAKEN_OUTCOMES,
  type IndexNowBuilder,
  type IndexNowOutcome,
  type IndexNowSource,
} from "@/shared/indexnow";

const urlListSchema = z.array(z.string());

async function getBuilder(projectId: string) {
  const [row] = await db
    .select({ builder: indexnowSettings.builder })
    .from(indexnowSettings)
    .where(eq(indexnowSettings.projectId, projectId))
    .limit(1);
  return row?.builder ?? null;
}

async function setBuilder(
  projectId: string,
  builder: IndexNowBuilder,
  updatedBy: string,
) {
  const row = { builder, updatedBy, updatedAt: new Date().toISOString() };
  await db
    .insert(indexnowSettings)
    .values({ projectId, ...row })
    .onConflictDoUpdate({ target: indexnowSettings.projectId, set: row });
}

/** Whether a person on the project has confirmed this version in the app.
 *  Any confirmed list counts, whatever IndexNow answered: the gate is about
 *  a person vouching for the site, not about a send succeeding. */
async function hasAttestation(projectId: string, version: string) {
  const [row] = await db
    .select({ id: indexnowSubmissions.id })
    .from(indexnowSubmissions)
    .where(
      and(
        eq(indexnowSubmissions.projectId, projectId),
        eq(indexnowSubmissions.attested, true),
        eq(indexnowSubmissions.attestationVersion, version),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** URLs IndexNow took for this host since `since`. */
async function sentSince(projectId: string, host: string, since: Date) {
  const rows = await db
    .select({ urlsJson: indexnowSubmissions.urlsJson })
    .from(indexnowSubmissions)
    .where(
      and(
        eq(indexnowSubmissions.projectId, projectId),
        eq(indexnowSubmissions.host, host),
        inArray(indexnowSubmissions.outcome, INDEXNOW_TAKEN_OUTCOMES),
        gt(indexnowSubmissions.createdAt, since.toISOString()),
      ),
    );
  return new Set(
    rows.flatMap((row) => urlListSchema.parse(JSON.parse(row.urlsJson))),
  );
}

/** When the host's last "too many sends" answer lets it send again. */
async function retryAfter(projectId: string, host: string, now: Date) {
  const [row] = await db
    .select({ retryAt: indexnowSubmissions.retryAt })
    .from(indexnowSubmissions)
    .where(
      and(
        eq(indexnowSubmissions.projectId, projectId),
        eq(indexnowSubmissions.host, host),
        gt(indexnowSubmissions.retryAt, now.toISOString()),
      ),
    )
    .orderBy(desc(indexnowSubmissions.retryAt))
    .limit(1);
  return row?.retryAt ? new Date(row.retryAt) : null;
}

/** Marks the host's lists still "sending" as interrupted. Call only while
 *  holding the host's send lock: no other send can be in flight, so any such
 *  row is from a send that stopped before its answer was saved. */
async function markInterrupted(projectId: string, host: string) {
  await db
    .update(indexnowSubmissions)
    .set({ outcome: "interrupted" })
    .where(
      and(
        eq(indexnowSubmissions.projectId, projectId),
        eq(indexnowSubmissions.host, host),
        eq(indexnowSubmissions.outcome, "sending"),
      ),
    );
}

async function start(input: {
  projectId: string;
  sentBy: string;
  source: IndexNowSource;
  host: string;
  urls: string[];
  attestationVersion: string;
  attested: boolean;
}) {
  const id = crypto.randomUUID();
  await db.insert(indexnowSubmissions).values({
    id,
    projectId: input.projectId,
    sentBy: input.sentBy,
    source: input.source,
    host: input.host,
    urlCount: input.urls.length,
    urlsJson: JSON.stringify(input.urls),
    attestationVersion: input.attestationVersion,
    attested: input.attested,
    outcome: "sending",
    createdAt: new Date().toISOString(),
  });
  return id;
}

async function finish(
  id: string,
  result: {
    outcome: IndexNowOutcome;
    httpStatus: number | null;
    retryAt: Date | null;
  },
) {
  await db
    .update(indexnowSubmissions)
    .set({
      outcome: result.outcome,
      httpStatus: result.httpStatus,
      retryAt: result.retryAt?.toISOString() ?? null,
    })
    .where(eq(indexnowSubmissions.id, id));
}

async function history(projectId: string, limit: number) {
  return db
    .select({
      id: indexnowSubmissions.id,
      createdAt: indexnowSubmissions.createdAt,
      urlCount: indexnowSubmissions.urlCount,
      source: indexnowSubmissions.source,
      host: indexnowSubmissions.host,
      outcome: indexnowSubmissions.outcome,
      retryAt: indexnowSubmissions.retryAt,
    })
    .from(indexnowSubmissions)
    .where(eq(indexnowSubmissions.projectId, projectId))
    .orderBy(desc(indexnowSubmissions.createdAt))
    .limit(limit);
}

export const IndexNowRepository = {
  getBuilder,
  setBuilder,
  hasAttestation,
  sentSince,
  retryAfter,
  markInterrupted,
  start,
  finish,
  history,
};
