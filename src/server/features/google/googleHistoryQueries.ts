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

/** Live projects with a Search Console or Analytics property connected. */
async function listConnectedProjects(source: "gsc" | "ga4") {
  const connections = source === "gsc" ? gscConnections : ga4Connections;
  const rows = await db
    .select({ projectId: connections.projectId })
    .from(connections)
    .innerJoin(projects, eq(projects.id, connections.projectId))
    .where(isNull(projects.archivedAt));
  return rows.map((row) => row.projectId);
}

/** The newest day already kept for a project, or null before the first sync. */
async function latestDate(source: "gsc" | "ga4", projectId: string) {
  const table = source === "gsc" ? gscDaily : ga4Daily;
  const [row] = await db
    .select({ date: max(table.date) })
    .from(table)
    .where(eq(table.projectId, projectId));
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
  listConnectedProjects,
  latestDate,
  keepGscRows,
  keepGa4Rows,
};
