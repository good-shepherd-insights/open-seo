import { sortBy } from "remeda";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INDEXNOW_ATTESTATION, INDEXNOW_MAX_HOSTS } from "@/shared/indexnow";
import { IndexNowService, type IndexNowCaller } from "./IndexNowService";

// Real SQLite with every migration; only the network is faked: the key file
// check (publicFetch) and the IndexNow POST (global fetch).
const { testDb, publicFetch } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb(), publicFetch: vi.fn() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/server/lib/public-fetch", () => ({ publicFetch }));
// The SSRF guard resolves DNS; these tests only cover IndexNow behavior.
vi.mock("@/server/lib/audit/url-policy", () => ({
  normalizeAndValidateStartUrl: async (url: string) => url,
}));

const KEY = "0123456789abcdef0123456789abcdef";
const scope = { projectId: "project", organizationId: "organization" };
const owner = { userId: "user-1", role: "owner" };
const app: IndexNowCaller = { ...owner, source: "app", attested: true };
const sam: IndexNowCaller = { ...owner, source: "sam", attested: false };
const PAGE = "https://openseo.so/pricing";
const fetchMock = vi.fn<typeof fetch>();

// Hosts are sent at the same time, so compare in host order.
const posts = () =>
  sortBy(
    fetchMock.mock.calls.map(([input, init]) => ({
      url: z.string().parse(input),
      body: z
        .object({ host: z.string() })
        .catchall(z.unknown())
        .parse(JSON.parse(z.string().parse(init?.body))),
    })),
    (post) => post.body.host,
  );
const rows = async () =>
  (
    await testDb.client.execute(
      "SELECT host, source, attested, attestation_version, outcome, url_count, retry_at FROM indexnow_submissions ORDER BY host, created_at",
    )
  ).rows.map((row) => ({ ...row }));

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    DELETE FROM indexnow_submissions; DELETE FROM indexnow_settings; DELETE FROM write_locks;
    UPDATE projects SET indexnow_key = '${KEY}' WHERE id = 'project';
  `);
  publicFetch.mockReset();
  publicFetch.mockImplementation(async () => new Response(KEY));
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  // The real address unless a test sets one, whatever the shell exports.
  vi.stubEnv("INDEXNOW_ENDPOINT", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("IndexNowService.submit refusals", () => {
  it("refuses a site without a key, fetching nothing and creating no key", async () => {
    await testDb.client.execute(
      "UPDATE projects SET indexnow_key = NULL WHERE id = 'project'",
    );
    await expect(IndexNowService.submit(scope, sam, [PAGE])).rejects.toThrow(
      "Set up IndexNow in Site Audit first: download your key file.",
    );
    expect(
      publicFetch,
      "no key file check without a key",
    ).not.toHaveBeenCalled();
    expect(fetchMock, "no IndexNow post without a key").not.toHaveBeenCalled();
    expect(
      (await IndexNowService.getSetup(scope)).key,
      "a refused send creates no key",
    ).toBeNull();
  });

  it("asks for the website first when the project has none, even with a key", async () => {
    await testDb.client.execute(
      "UPDATE projects SET domain = NULL WHERE id = 'project'",
    );
    await expect(IndexNowService.submit(scope, sam, [PAGE])).rejects.toThrow(
      "Add the project's website before using IndexNow.",
    );
    expect(
      publicFetch,
      "no key file check without a website",
    ).not.toHaveBeenCalled();
  });

  it("refuses a member who can't manage integrations", async () => {
    await expect(
      IndexNowService.submit(scope, { ...app, role: "member" }, [PAGE]),
    ).rejects.toThrow();
  });

  it("refuses SAM until a person has confirmed in the app", async () => {
    const refused = IndexNowService.submit(scope, sam, [PAGE]);
    await expect(refused).rejects.toThrow("tick the confirmation first");
    await expect(refused).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      IndexNowService.submit(scope, { ...app, attested: false }, [PAGE]),
    ).rejects.toThrow("tick the confirmation first");
    expect(fetchMock).not.toHaveBeenCalled();

    await IndexNowService.submit(scope, app, [PAGE]);
    const result = await IndexNowService.submit(scope, sam, [
      "https://openseo.so/about",
    ]);
    expect(result.hosts[0]?.status).toBe("received");
    expect(await rows()).toMatchObject([
      { source: "app", attested: 1 },
      { source: "sam", attested: 0 },
    ]);
  });
});

describe("IndexNowService.submit", () => {
  it("sends one list per host to the shared address with keyLocation", async () => {
    const result = await IndexNowService.submit(scope, app, [
      PAGE,
      "https://www.openseo.so/blog",
      "https://elsewhere.com/x",
    ]);
    expect(posts()).toEqual([
      {
        url: "https://api.indexnow.org/indexnow",
        body: {
          host: "openseo.so",
          key: KEY,
          keyLocation: `https://openseo.so/${KEY}.txt`,
          urlList: [PAGE],
        },
      },
      {
        url: "https://api.indexnow.org/indexnow",
        body: {
          host: "www.openseo.so",
          key: KEY,
          keyLocation: `https://www.openseo.so/${KEY}.txt`,
          urlList: ["https://www.openseo.so/blog"],
        },
      },
    ]);
    expect(result.leftOut).toEqual([
      { url: "https://elsewhere.com/x", reason: "off_site" },
    ]);
    expect(await rows()).toMatchObject([
      {
        source: "app",
        attested: 1,
        attestation_version: INDEXNOW_ATTESTATION.version,
        outcome: "received",
        url_count: 1,
      },
      { host: "www.openseo.so", outcome: "received" },
    ]);
  });

  it("sends to INDEXNOW_ENDPOINT when it is set", async () => {
    vi.stubEnv("INDEXNOW_ENDPOINT", "https://stub.example/indexnow");
    await IndexNowService.submit(scope, app, [PAGE]);
    expect(posts().map((post) => post.url)).toEqual([
      "https://stub.example/indexnow",
    ]);
  });

  it("refuses an INDEXNOW_ENDPOINT that isn't a full URL, sending nothing", async () => {
    vi.stubEnv("INDEXNOW_ENDPOINT", "stub.example/indexnow");
    await expect(IndexNowService.submit(scope, app, [PAGE])).rejects.toThrow(
      "INDEXNOW_ENDPOINT must be a full URL",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it("leaves out pages sent in the last 10 minutes", async () => {
    await IndexNowService.submit(scope, app, [PAGE]);
    const again = await IndexNowService.submit(scope, app, [
      PAGE,
      "https://openseo.so/new",
    ]);
    expect(again.leftOut).toEqual([{ url: PAGE, reason: "sent_recently" }]);
    expect(posts()[1]?.body.urlList).toEqual(["https://openseo.so/new"]);
  });

  it("sends at most INDEXNOW_MAX_HOSTS hosts and leaves out the rest", async () => {
    const urls = Array.from(
      { length: INDEXNOW_MAX_HOSTS + 1 },
      (_, i) => `https://s${String(i).padStart(2, "0")}.openseo.so/`,
    );
    const result = await IndexNowService.submit(scope, app, urls);
    expect(result.hosts).toHaveLength(INDEXNOW_MAX_HOSTS);
    expect(fetchMock).toHaveBeenCalledTimes(INDEXNOW_MAX_HOSTS);
    expect(result.leftOut).toEqual([
      { url: urls[INDEXNOW_MAX_HOSTS], reason: "too_many_hosts" },
    ]);
  });

  it("marks a list left as sending by a stopped send as interrupted", async () => {
    await testDb.client.execute(`
      INSERT INTO indexnow_submissions (id, project_id, sent_by, source, host,
        url_count, urls_json, attestation_version, attested, outcome, created_at)
      VALUES ('stale', 'project', 'user-1', 'app', 'openseo.so', 1, '[]', 'v',
        1, 'sending', '2026-12-17T00:00:00.000Z')`);
    await IndexNowService.submit(scope, app, [PAGE]);
    expect(
      (
        await testDb.client.execute(
          "SELECT outcome FROM indexnow_submissions WHERE id = 'stale'",
        )
      ).rows[0]?.outcome,
    ).toBe("interrupted");
  });

  it("sends nothing when the key file isn't in place", async () => {
    publicFetch.mockImplementation(
      async () => new Response(null, { status: 404 }),
    );
    const result = await IndexNowService.submit(scope, app, [PAGE]);
    expect(result.hosts[0]).toMatchObject({
      status: "not_sent",
      urlCount: 0,
      message: "The key file isn't at the top folder of openseo.so.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it.each([
    [301, "moved"],
    [503, "unreachable"],
  ])("treats a key file answering %i as not in place", async (status) => {
    publicFetch.mockImplementation(async () => new Response(null, { status }));
    const result = await IndexNowService.submit(scope, app, [PAGE]);
    expect(result.hosts[0]?.status).toBe("not_sent");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not retry a rejected key", async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 403 }),
    );
    const result = await IndexNowService.submit(scope, app, [PAGE]);
    expect(result.hosts[0]).toMatchObject({
      status: "key_rejected",
      urlCount: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("holds the host until IndexNow's retry time after too many sends", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(null, { status: 429, headers: { "retry-after": "3600" } }),
    );
    const first = await IndexNowService.submit(scope, app, [PAGE]);
    expect(first.hosts[0]?.status).toBe("rate_limited");
    const retryAt = first.hosts[0]?.retryAt;
    expect(Date.parse(retryAt ?? "") - Date.now()).toBeGreaterThan(3500_000);

    const second = await IndexNowService.submit(scope, app, [
      "https://openseo.so/other",
    ]);
    expect(second.hosts[0]).toMatchObject({ status: "not_sent", retryAt });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("IndexNowService.checkKeyFiles", () => {
  it("refuses a member who can't manage integrations", async () => {
    await expect(
      IndexNowService.checkKeyFiles(scope, { ...owner, role: "member" }),
    ).rejects.toThrow();
    expect(publicFetch).not.toHaveBeenCalled();
  });
});

describe("IndexNowService.createKey", () => {
  const noKey = () =>
    testDb.client.execute(
      "UPDATE projects SET indexnow_key = NULL WHERE id = 'project'",
    );

  it("refuses a member who can't manage integrations and creates no key", async () => {
    await noKey();
    await expect(
      IndexNowService.createKey(scope, { ...owner, role: "member" }),
      "a member can't create the key",
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(
      (await IndexNowService.getSetup(scope)).key,
      "a refused member leaves the project without a key",
    ).toBeNull();
  });

  it("returns the same key on a second call", async () => {
    await noKey();
    const first = await IndexNowService.createKey(scope, owner);
    expect(first.key, "the first call creates a key").toMatch(/^[0-9a-f]{32}$/);
    expect(
      await IndexNowService.createKey(scope, owner),
      "a second call returns the first key",
    ).toEqual(first);
  });

  it("keeps a key the project already has", async () => {
    expect(
      await IndexNowService.createKey(scope, owner),
      "an existing key is never replaced",
    ).toEqual({ domain: "openseo.so", key: KEY });
    expect((await IndexNowService.getSetup(scope)).key).toBe(KEY);
  });
});
