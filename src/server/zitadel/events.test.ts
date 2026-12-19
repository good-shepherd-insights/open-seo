import { beforeEach, describe, expect, it, vi } from "vitest";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
const { handleZitadelEvent, isSigned, onZitadelEvent } =
  await import("./events");

const KEY = "signing-key";
const NOW_SECONDS = 1_800_000_000;
const SECOND = 1000;
const HEX = 16;
const JUST_TOO_OLD_SECONDS = 301;
const sql = (statement: string) => testDb.client.execute(statement);

/** Zitadel's header for `body` at `t` (pkg/actions/signing.go). */
async function sign(body: string, t: number, key = KEY) {
  const hmac = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    hmac,
    new TextEncoder().encode(`${t}.${body}`),
  );
  const hex = [...new Uint8Array(mac)]
    .map((byte) => byte.toString(HEX).padStart(2, "0"))
    .join("");
  return `t=${t},v1=${hex}`;
}

describe("isSigned", () => {
  const body = '{"event_type":"user.locked"}';
  const now = NOW_SECONDS * SECOND;
  it("accepts Zitadel's signature and nothing else", async () => {
    expect(await isSigned(body, await sign(body, NOW_SECONDS), KEY, now)).toBe(
      true,
    );
    expect(
      await isSigned(body, await sign(body, NOW_SECONDS, "other"), KEY, now),
    ).toBe(false);
    expect(
      await isSigned(`${body} `, await sign(body, NOW_SECONDS), KEY, now),
    ).toBe(false);
    expect(await isSigned(body, null, KEY, now)).toBe(false);
  });
  it("refuses a signature dated in the future", async () => {
    const ahead = NOW_SECONDS + JUST_TOO_OLD_SECONDS;
    expect(await isSigned(body, await sign(body, ahead), KEY, now)).toBe(false);
  });

  it("refuses a replay older than five minutes", async () => {
    const old = NOW_SECONDS - JUST_TOO_OLD_SECONDS;
    expect(await isSigned(body, await sign(body, old), KEY, now)).toBe(false);
  });
});

/** Waypoint user `user` signed in as Zitadel user `zitadelUser`, with a session and an API key. */
async function person(user: string, zitadelUser: string) {
  await sql(
    `INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES ('${user}', '${user}', '${user}@example.com', 1, 0, 0)`,
  );
  await sql(
    `INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at) VALUES ('a-${user}', '${zitadelUser}', 'zitadel', '${user}', 0, 0)`,
  );
  await sql(
    `INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at) VALUES ('s-${user}', 't-${user}', '${user}', 9999999999999, 0, 0)`,
  );
  await sql(
    `INSERT INTO apikey (id, key, reference_id, created_at, updated_at) VALUES ('k-${user}', 'key-${user}', '${user}', 0, 0)`,
  );
  await sql(
    `INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ('m-${user}', 'company', '${user}', 'member', 0)`,
  );
}
const access = async (user: string) => ({
  sessions: (await sql(`SELECT id FROM session WHERE user_id = '${user}'`)).rows
    .length,
  keys: (await sql(`SELECT id FROM apikey WHERE reference_id = '${user}'`)).rows
    .length,
  members: (await sql(`SELECT id FROM member WHERE user_id = '${user}'`)).rows
    .length,
});
const event = (event_type: string, aggregateID: string, payload?: object) => ({
  event_type,
  aggregateID,
  event_payload: payload && btoa(JSON.stringify(payload)),
});

beforeEach(async () => {
  await testDb.client.executeMultiple(
    "DELETE FROM zitadel_grants; DELETE FROM zitadel_organizations; DELETE FROM member; DELETE FROM apikey; DELETE FROM session; DELETE FROM account; DELETE FROM user; DELETE FROM organization;",
  );
  await testDb.client.executeMultiple(`
    INSERT INTO organization (id, name, slug, created_at) VALUES ('company', 'C', 'c', 0);
    INSERT INTO zitadel_organizations (zitadel_org_id, organization_id) VALUES ('z-org', 'company');
  `);
  await person("ada", "z-ada");
  await person("bob", "z-bob");
});

const PROJECT = "waypoint-project";
const handle = (eventType: string, aggregate: string, payload?: object) =>
  onZitadelEvent(event(eventType, aggregate, payload), PROJECT);

describe("POST /api/zitadel/events", () => {
  const env = { ZITADEL_EVENTS_SIGNING_KEY: KEY, ZITADEL_PROJECT_ID: PROJECT };
  const post = async (body: string, signature?: string) =>
    (
      await handleZitadelEvent(
        new Request("https://x/api/zitadel/events", {
          method: "POST",
          body,
          headers: signature ? { "zitadel-signature": signature } : {},
        }),
        env,
      )
    ).status;
  const now = Math.floor(Date.now() / SECOND);

  it("does not exist without a signing key", async () => {
    const status = (
      await handleZitadelEvent(new Request("https://x", { method: "POST" }), {})
    ).status;
    expect(status).toBe(404);
  });

  it("acts only on a signed, well-formed event", async () => {
    const body = JSON.stringify(event("user.locked", "z-ada"));
    expect(await post(body)).toBe(401);
    expect(await post("not json", await sign("not json", now))).toBe(400);
    expect(await post("{}", await sign("{}", now))).toBe(400);
    expect(await access("ada")).toEqual({ sessions: 1, keys: 1, members: 1 });
    expect(await post(body, await sign(body, now))).toBe(200);
    expect(await access("ada")).toEqual({ sessions: 0, keys: 0, members: 0 });
  });
});

describe("onZitadelEvent", () => {
  it("ends sessions and API keys when a grant naming only itself is deactivated", async () => {
    await handle("user.grant.added", "g-1", {
      userId: "z-ada",
      projectId: PROJECT,
    });
    expect(await access("ada")).toEqual({ sessions: 1, keys: 1, members: 1 });
    await handle("user.grant.deactivated", "g-1");
    expect(await access("ada")).toEqual({ sessions: 0, keys: 0, members: 0 });
    expect(await access("bob")).toEqual({ sessions: 1, keys: 1, members: 1 });
  });

  it("does the same for a cascade removal", async () => {
    await handle("user.grant.added", "g-1", {
      userId: "z-ada",
      projectId: PROJECT,
    });
    await handle("user.grant.cascade.removed", "g-1");
    expect(await access("ada")).toEqual({ sessions: 0, keys: 0, members: 0 });
  });

  it("ends access on a removed grant or a locked user", async () => {
    await handle("user.grant.removed", "g-2", { userId: "z-ada" });
    await handle("user.locked", "z-bob");
    expect(await access("ada")).toEqual({ sessions: 0, keys: 0, members: 0 });
    expect(await access("bob")).toEqual({ sessions: 0, keys: 0, members: 0 });
  });

  it("ends access for everyone when the company is removed", async () => {
    await handle("org.removed", "z-org");
    expect(await access("ada")).toEqual({ sessions: 0, keys: 0, members: 0 });
    expect(await access("bob")).toEqual({ sessions: 0, keys: 0, members: 0 });
  });

  it("ignores another product's grants", async () => {
    await handle("user.grant.removed", "g-9", {
      userId: "z-ada",
      projectId: "other",
    });
    expect(await access("ada")).toEqual({ sessions: 1, keys: 1, members: 1 });
  });

  it("leaves everyone alone for a new grant", async () => {
    await handle("user.grant.added", "g-1", {
      userId: "z-ada",
      projectId: PROJECT,
    });
    expect(await access("ada")).toEqual({ sessions: 1, keys: 1, members: 1 });
  });
});
