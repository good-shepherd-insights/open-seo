import { readFileSync, rmSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { GscService as gsc } from "@/server/features/gsc/services/GscService";
import { Ga4Service as ga4 } from "@/server/features/ga4/services/Ga4Service";

const usesBetterAuthServer = vi.hoisted(() => vi.fn());
const { directory, testDb } = await vi.hoisted(async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const dir = mkdtempSync(path.join(tmpdir(), "connector-is-member-"));
  return {
    directory: dir,
    testDb: drizzle(createClient({ url: `file:${path.join(dir, "test.db")}` })),
  };
});
const client = testDb.$client;
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/lib/runtime-env", () => ({ usesBetterAuthServer }));
vi.mock("@/db", () => ({ db: testDb }));

beforeAll(async () => {
  await client.executeMultiple(`
    CREATE TABLE user (id text PRIMARY KEY);
    CREATE TABLE organization (id text PRIMARY KEY);
    CREATE TABLE projects (id text PRIMARY KEY);
    CREATE TABLE member (id text PRIMARY KEY, organization_id text NOT NULL, user_id text NOT NULL, role text NOT NULL, created_at integer NOT NULL);
    INSERT INTO user VALUES ('stays'), ('left');
    INSERT INTO organization VALUES ('org1'), ('org2');
    INSERT INTO projects VALUES ('p1'), ('p2');
    INSERT INTO member VALUES ('m1', 'org1', 'stays', 'owner', 0), ('m2', 'org2', 'left', 'owner', 0);
  `);
  for (const file of [
    "drizzle/sqlite/0019_true_absorbing_man.sql",
    "drizzle/sqlite/0039_ga4_connections.sql",
  ]) {
    await client.executeMultiple(
      readFileSync(file, "utf8")
        .split("--> statement-breakpoint")
        .filter((sql) => !sql.includes("ALTER TABLE"))
        .join("\n"),
    );
  }
  await client.executeMultiple(`
    ALTER TABLE gsc_connections ADD gsc_account_id text;
    ALTER TABLE gsc_connections ADD history_synced_through text;
    ALTER TABLE gsc_connections ADD sitemap_writes_allowed integer DEFAULT false NOT NULL;
    ALTER TABLE gsc_connections ADD indexing_writes_allowed integer DEFAULT false NOT NULL;
    ALTER TABLE ga4_connections ADD history_synced_through text;
    ${readFileSync("drizzle/sqlite/0077_gsc_platform.sql", "utf8").replaceAll("--> statement-breakpoint", "")}
    INSERT INTO gsc_connections (id, project_id, organization_id, site_url, connected_by_user_id)
      VALUES ('g1', 'p1', 'org1', 'https://one.example/', 'stays'), ('g2', 'p2', 'org1', 'https://two.example/', 'left');
    INSERT INTO ga4_connections (id, project_id, organization_id, property_id, property_display_name, property_time_zone, property_currency_code, connected_by_user_id, ga4_account_id)
      VALUES ('a1', 'p1', 'org1', 'properties/1', 'One', 'UTC', 'USD', 'stays', 'google-a'), ('a2', 'p2', 'org1', 'properties/2', 'Two', 'UTC', 'USD', 'left', 'google-b');
  `);
});

afterAll(() => {
  client.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
});

beforeEach(() => {
  usesBetterAuthServer.mockResolvedValue(true);
});

it("stops serving a connection once the member who made it has left the organization", async () => {
  // 'left' is still a member of org2, but the connection belongs to org1.
  expect(await gsc.getConnection("p1")).toMatchObject({ id: "g1" });
  expect(await gsc.getConnection("p2")).toBeNull();
  expect(await ga4.getConnection("p1")).toMatchObject({ id: "a1" });
  expect(await ga4.getConnection("p2")).toBeNull();
});

it("keeps every connection where there are no member rows to check", async () => {
  usesBetterAuthServer.mockResolvedValue(false);
  expect(await gsc.getConnection("p2")).toMatchObject({ id: "g2" });
  expect(await ga4.getConnection("p2")).toMatchObject({ id: "a2" });
});
