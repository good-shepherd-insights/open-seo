import { eq, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import { executeInBatches } from "@/db/runBatch";
import {
  ga4Connections,
  ga4Daily,
  gscConnections,
  gscDaily,
  projects,
} from "@/db/schema";

/** Live projects with a Search Console property connected. */
async function listGscProjects() {
  const rows = await db
    .select({ projectId: gscConnections.projectId })
    .from(gscConnections)
    .innerJoin(projects, eq(projects.id, gscConnections.projectId))
    .where(isNull(projects.archivedAt));
  return rows.map((row) => row.projectId);
}

/** Live projects with an Analytics property connected. */
async function listGa4Projects() {
  const rows = await db
    .select({ projectId: ga4Connections.projectId })
    .from(ga4Connections)
    .innerJoin(projects, eq(projects.id, ga4Connections.projectId))
    .where(isNull(projects.archivedAt));
  return rows.map((row) => row.projectId);
}

/** The newest day already kept for a project, or null before the first sync. */
async function latestGscDate(projectId: string) {
  const [row] = await db
    .select({ date: max(gscDaily.date) })
    .from(gscDaily)
    .where(eq(gscDaily.projectId, projectId));
  return row?.date ?? null;
}

async function latestGa4Date(projectId: string) {
  const [row] = await db
    .select({ date: max(ga4Daily.date) })
    .from(ga4Daily)
    .where(eq(ga4Daily.projectId, projectId));
  return row?.date ?? null;
}

// Google revises its last few days, so a day pulled again replaces its numbers.
async function keepGscRows(rows: (typeof gscDaily.$inferInsert)[]) {
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(gscDaily)
      .values(row)
      .onConflictDoUpdate({
        target: [
          gscDaily.projectId,
          gscDaily.date,
          gscDaily.page,
          gscDaily.query,
        ],
        set: {
          clicks: row.clicks,
          impressions: row.impressions,
          ctr: row.ctr,
          position: row.position,
          fetchedAt: row.fetchedAt,
        },
      }),
  );
}

async function keepGa4Rows(rows: (typeof ga4Daily.$inferInsert)[]) {
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(ga4Daily)
      .values(row)
      .onConflictDoUpdate({
        target: [ga4Daily.projectId, ga4Daily.date, ga4Daily.landingPage],
        set: {
          sessions: row.sessions,
          activeUsers: row.activeUsers,
          engagedSessions: row.engagedSessions,
          keyEvents: row.keyEvents,
          fetchedAt: row.fetchedAt,
        },
      }),
  );
}

export const GoogleHistoryRepository = {
  listGscProjects,
  listGa4Projects,
  latestGscDate,
  latestGa4Date,
  keepGscRows,
  keepGa4Rows,
};
