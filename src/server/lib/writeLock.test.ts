import { beforeEach, describe, expect, it, vi } from "vitest";
import { WriteLock } from "./writeLock";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));

const KEY = "project:sitemap:sc-domain:example.com";
const at = (iso: string) => new Date(iso);
const take = (now: string, until: string) =>
  WriteLock.take({
    key: KEY,
    projectId: "project",
    now: at(now),
    until: at(until),
  });

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.execute("DELETE FROM write_locks");
});

describe("WriteLock", () => {
  it("is taken once until it expires", async () => {
    expect(await take("2026-12-16T00:00:00Z", "2026-12-17T00:00:00Z")).toBe(
      true,
    );
    expect(await take("2026-12-16T12:00:00Z", "2026-12-17T12:00:00Z")).toBe(
      false,
    );
    expect(await take("2026-12-17T00:00:01Z", "2026-12-18T00:00:01Z")).toBe(
      true,
    );
  });

  it("setUntil moves the window", async () => {
    await take("2026-12-16T00:00:00Z", "2026-12-17T00:00:00Z");
    await WriteLock.setUntil(KEY, at("2026-12-16T01:00:00Z"));
    expect(await take("2026-12-16T02:00:00Z", "2026-12-17T02:00:00Z")).toBe(
      true,
    );
    await WriteLock.setUntil(KEY, at("2026-12-20T00:00:00Z"));
    expect(await take("2026-12-19T00:00:00Z", "2026-12-20T00:00:00Z")).toBe(
      false,
    );
  });

  it("fills project_id on a lock carried over without one", async () => {
    await testDb.client.execute(
      `INSERT INTO write_locks (key, locked_until) VALUES ('${KEY}', '2026-12-01T00:00:00.000Z')`,
    );
    expect(await take("2026-12-16T00:00:00Z", "2026-12-17T00:00:00Z")).toBe(
      true,
    );
    const { rows } = await testDb.client.execute(
      "SELECT project_id FROM write_locks",
    );
    expect(rows.map((row) => row.project_id)).toEqual(["project"]);
  });
});
