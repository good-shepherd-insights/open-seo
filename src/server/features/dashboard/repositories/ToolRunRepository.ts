import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { backlinkSnapshots, toolRunRows, toolRuns } from "@/db/schema";

export type ToolRunTool = (typeof toolRuns.$inferSelect)["tool"];
type ToolRunFields = Omit<
  typeof toolRuns.$inferInsert,
  "id" | "projectId" | "tool" | "target" | "ranAt"
>;
export type ToolRunRowInput = Omit<
  typeof toolRunRows.$inferInsert,
  "runId" | "position"
>;

/**
 * Records a tool run for the project: creates or refreshes the run for this
 * tool and target, and replaces its top rows when `rows` is given. With
 * `latestOnly`, the tool's runs for other targets are dropped, so the project
 * keeps one run of that tool.
 */
async function recordRun(input: {
  projectId: string;
  tool: ToolRunTool;
  target: string;
  fields?: ToolRunFields;
  rows?: ToolRunRowInput[];
  latestOnly?: boolean;
}) {
  const ranAt = new Date().toISOString();
  const [run] = await db
    .insert(toolRuns)
    .values({
      id: crypto.randomUUID(),
      projectId: input.projectId,
      tool: input.tool,
      target: input.target,
      ranAt,
      ...input.fields,
    })
    .onConflictDoUpdate({
      target: [toolRuns.projectId, toolRuns.tool, toolRuns.target],
      set: { ranAt, ...input.fields },
    })
    .returning({ id: toolRuns.id });
  const rows = input.rows;
  // D1 rejects an empty batch.
  if (!run || (!input.latestOnly && !rows)) return;
  await runBatch((tx) => [
    ...(input.latestOnly
      ? [
          tx
            .delete(toolRuns)
            .where(
              and(
                eq(toolRuns.projectId, input.projectId),
                eq(toolRuns.tool, input.tool),
                ne(toolRuns.id, run.id),
              ),
            ),
        ]
      : []),
    ...(rows
      ? [
          tx.delete(toolRunRows).where(eq(toolRunRows.runId, run.id)),
          ...(rows.length
            ? [
                tx.insert(toolRunRows).values(
                  rows.map((row, position) => ({
                    ...row,
                    runId: run.id,
                    position,
                  })),
                ),
              ]
            : []),
        ]
      : []),
  ]);
}

/** The project's runs of one tool, newest first, each with its top rows. */
async function listRuns(projectId: string, tool: ToolRunTool) {
  const runs = await db
    .select()
    .from(toolRuns)
    .where(and(eq(toolRuns.projectId, projectId), eq(toolRuns.tool, tool)))
    .orderBy(desc(toolRuns.ranAt));
  if (!runs.length) return [];
  const rows = await db
    .select()
    .from(toolRunRows)
    .where(
      inArray(
        toolRunRows.runId,
        runs.map((run) => run.id),
      ),
    )
    .orderBy(asc(toolRunRows.position));
  return runs.map((run) => ({
    ...run,
    rows: rows.filter((row) => row.runId === run.id),
  }));
}

async function saveBacklinkSnapshot(
  snapshot: Omit<typeof backlinkSnapshots.$inferInsert, "id" | "capturedAt">,
) {
  await db
    .insert(backlinkSnapshots)
    .values({ ...snapshot, capturedAt: new Date().toISOString() });
}

/** The latest backlink counts stored for this project and domain. */
async function getLatestBacklinkSnapshot(projectId: string, domain: string) {
  const [row] = await db
    .select()
    .from(backlinkSnapshots)
    .where(
      and(
        eq(backlinkSnapshots.projectId, projectId),
        eq(backlinkSnapshots.domain, domain),
      ),
    )
    .orderBy(desc(backlinkSnapshots.capturedAt), desc(backlinkSnapshots.id))
    .limit(1);
  return row ?? null;
}

/** Every backlink count stored for this project and domain, oldest first. */
async function listBacklinkSnapshots(projectId: string, domain: string) {
  return db
    .select({
      backlinks: backlinkSnapshots.backlinks,
      referringDomains: backlinkSnapshots.referringDomains,
      capturedAt: backlinkSnapshots.capturedAt,
    })
    .from(backlinkSnapshots)
    .where(
      and(
        eq(backlinkSnapshots.projectId, projectId),
        eq(backlinkSnapshots.domain, domain),
      ),
    )
    .orderBy(asc(backlinkSnapshots.capturedAt));
}

export const ToolRunRepository = {
  listBacklinkSnapshots,
  recordRun,
  listRuns,
  saveBacklinkSnapshot,
  getLatestBacklinkSnapshot,
};
