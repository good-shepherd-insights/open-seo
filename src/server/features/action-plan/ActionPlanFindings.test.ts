import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { sort } from "remeda";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionPlanService } from "./ActionPlanService";

// Real SQL over every SQLite migration: the project scoping lives in the
// queries' where clauses, which a mocked query builder would not exercise.
const state = vi.hoisted(() => ({ database: null as DatabaseSync | null }));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db", async () => {
  const db = drizzle(async (query, params, method) => {
    if (!state.database) throw new Error("Database not initialized");
    const statement = state.database.prepare(query);
    const values = params.map((value: unknown): SQLInputValue => {
      if (
        value === null ||
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "bigint"
      )
        return value;
      throw new Error("Unexpected SQL parameter");
    });
    if (method === "run") {
      statement.run(...values);
      return { rows: [] };
    }
    const rows = statement.all(...values).map((row) => Object.values(row));
    return { rows: method === "get" ? (rows[0] ?? []) : rows };
  });
  return { db };
});

beforeEach(() => {
  state.database?.close();
  state.database = new DatabaseSync(":memory:");
  const migrations = sort(
    readdirSync("drizzle/sqlite").filter((name) => name.endsWith(".sql")),
    (a, b) => a.localeCompare(b),
  );
  for (const file of migrations) {
    state.database.exec(readFileSync(`drizzle/sqlite/${file}`, "utf8"));
  }
  state.database.exec(`
    PRAGMA foreign_keys = ON;
    INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES
      ('alice', 'Alice', 'alice@example.com', 1, 0, 0);
    INSERT INTO organization (id, name, slug, created_at) VALUES
      ('org-a', 'A', 'a', 0),
      ('org-b', 'B', 'b', 0);
    INSERT INTO projects (id, organization_id, name) VALUES
      ('p-a', 'org-a', 'A project'),
      ('p-b', 'org-b', 'B project');
  `);
});

describe("SAM findings on the action plan", () => {
  it("adds, lists, marks done and removes a finding within its project only", async () => {
    const { id } = await ActionPlanService.addFinding({
      projectId: "p-a",
      card: "Site audit",
      text: "Fix the missing titles",
      createdByUserId: "alice",
    });
    const added = { id, card: "Site audit", text: "Fix the missing titles" };
    expect(await ActionPlanService.listFindings("p-a")).toEqual([
      { ...added, doneAt: null },
    ]);

    // Another organization's project neither sees nor changes it.
    expect(await ActionPlanService.listFindings("p-b")).toEqual([]);
    await ActionPlanService.setFindingDone("p-b", id, true);
    await ActionPlanService.removeFinding("p-b", id);
    expect(await ActionPlanService.listFindings("p-a")).toEqual([
      { ...added, doneAt: null },
    ]);

    await ActionPlanService.setFindingDone("p-a", id, true);
    expect(await ActionPlanService.listFindings("p-a")).toEqual([
      { ...added, doneAt: expect.any(String) },
    ]);
    await ActionPlanService.removeFinding("p-a", id);
    expect(await ActionPlanService.listFindings("p-a")).toEqual([]);
  });
});
