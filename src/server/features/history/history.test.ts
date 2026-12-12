import type { Client } from "@libsql/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type * as Ai from "./aiHistory";
import type * as Backlink from "./backlinkHistory";
import type * as Business from "./businessHistory";
import type * as Keyword from "./keywordHistory";
import type * as Serp from "./serpHistory";
import type * as RunBatch from "@/db/runBatch";
import { migratedSqlite } from "./sqliteTestDb";

// The writers against a real SQLite database built from the migrations, so
// keys, conflict clauses and multi-row inserts run as production SQL.

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));

// runBatch and the repositories reach the test database through these.
const testDb = vi.hoisted(() => {
  const holder = { current: {} };
  const proxy = new Proxy(
    {},
    { get: (_, key) => Reflect.get(holder.current, key) },
  );
  return { holder, proxy };
});
vi.mock("@/db/d1/client", () => ({ d1Db: testDb.proxy }));
vi.mock("@/db", () => ({ db: testDb.proxy }));

let client: Client;
let ai: typeof Ai;
let backlink: typeof Backlink;
let business: typeof Business;
let keyword: typeof Keyword;
let serp: typeof Serp;
let runBatch: typeof RunBatch;

beforeAll(async () => {
  const test = await migratedSqlite();
  client = test.client;
  testDb.holder.current = test.db;
  [ai, backlink, business, keyword, serp, runBatch] = await Promise.all([
    import("./aiHistory"),
    import("./backlinkHistory"),
    import("./businessHistory"),
    import("./keywordHistory"),
    import("./serpHistory"),
    import("@/db/runBatch"),
  ]);
});

afterAll(() => client.close());

const count = async (table: string) =>
  Number(
    (await client.execute(`SELECT count(*) AS n FROM ${table}`)).rows[0]?.n,
  );

const market = { locationCode: 2840, languageCode: "en" };

const labsItem = (volume: number) => ({
  keyword: "roofer annapolis",
  keyword_info: {
    search_volume: volume,
    monthly_searches: [
      { year: 2026, month: 10, search_volume: volume },
      { year: 2026, month: 11, search_volume: volume },
    ],
  },
});

describe("history writers", () => {
  it("splits inserts to fit D1's 100 bound values per statement", () => {
    const rows = Array.from({ length: 250 }, (_, i) => ({ a: i, b: i, c: i }));
    const chunks = runBatch.chunkRows(rows);
    expect(chunks.map((chunk) => chunk.length)).toEqual([
      33, 33, 33, 33, 33, 33, 33, 19,
    ]);
  });

  it("keeps a large fetch in multi-row statements", async () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({
      keyword_data: { keyword: `kw ${i}`, keyword_info: { search_volume: i } },
      ranked_serp_element: {
        serp_item: { rank_absolute: 3, url: "https://a.com/" },
      },
    }));
    await keyword.keepRankedKeywords(
      "proj_1",
      { ...market, target: "a.com" },
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- trimmed DataForSEO items
      { items } as unknown as Parameters<typeof keyword.keepRankedKeywords>[2],
    );
    expect(await count("domain_keyword_rankings")).toBe(1000);
  });

  it("adds metric rows per fetch but keeps one row per keyword and month", async () => {
    type Items = Parameters<typeof keyword.keepLabsKeywords>[2];
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- trimmed DataForSEO items
    await keyword.keepLabsKeywords("proj_1", market, [
      labsItem(100),
    ] as unknown as Items);
    await new Promise((resolve) => setTimeout(resolve, 5));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- trimmed DataForSEO items
    await keyword.keepLabsKeywords("proj_1", market, [
      labsItem(140),
    ] as unknown as Items);
    expect(await count("keyword_metrics_history")).toBe(2);
    const months = await client.execute(
      "SELECT month, search_volume FROM keyword_monthly_volumes ORDER BY month",
    );
    expect(months.rows.map((row) => [row.month, row.search_volume])).toEqual([
      ["2026-10", 140],
      ["2026-11", 140],
    ]);
  });

  it("writes a results page and its results together", async () => {
    const items = [1, 2, 3].map((rank) => ({
      type: "organic",
      rank_absolute: rank,
      domain: `d${rank}.com`,
    }));
    await serp.keepSerp(
      "proj_1",
      { keyword: "roofer" },
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- trimmed SERP items
      items as unknown as Parameters<typeof serp.keepSerp>[2],
    );
    expect(await count("serp_snapshots")).toBe(1);
    expect(await count("serp_results")).toBe(3);
  });

  it("keeps a reviews task once however often it is collected", async () => {
    const result = {
      cid: "123",
      title: "Severn Ridge Roofing",
      datetime: "2026-12-12 14:03:11 +00:00",
    };
    const reviews = [
      { review_id: "r1", rating: { value: 5 }, review_text: "Great" },
    ];
    await business.keepBusinessReviews("proj_1", result, reviews);
    await business.keepBusinessReviews("proj_1", result, reviews);
    const rows = await client.execute(
      "SELECT captured_at FROM business_reviews",
    );
    expect(rows.rows.map((row) => row.captured_at)).toEqual([
      "2026-12-12T14:03:11.000Z",
    ]);
  });

  it("keeps one backlink history row per month, updated by later reports", async () => {
    await backlink.keepBacklinkHistory("proj_1", { target: "a.com" }, [
      { date: "2026-11-01 00:00:00 +00:00", backlinks: 10 },
    ]);
    await backlink.keepBacklinkHistory("proj_1", { target: "a.com" }, [
      { date: "2026-11-01 00:00:00 +00:00", backlinks: 12 },
      { date: "2026-12-01 00:00:00 +00:00", backlinks: 13 },
    ]);
    const rows = await client.execute(
      "SELECT month, backlinks FROM backlink_history ORDER BY month",
    );
    expect(rows.rows.map((row) => [row.month, row.backlinks])).toEqual([
      ["2026-11", 12],
      ["2026-12", 13],
    ]);
  });

  it("files a brand comparison under each group's own target", async () => {
    await ai.keepCrossAiMentions(
      "proj_1",
      {
        ...market,
        groups: [
          { key: "us", target: { domain: "us.com" } },
          { key: "them", target: { domain: "them.com" } },
        ],
      },
      [
        { key: "us", platform: [{ key: "google", mentions: 4 }] },
        { key: "them", platform: [{ key: "google", mentions: 9 }] },
      ],
    );
    const rows = await client.execute(
      "SELECT target, mentions FROM ai_mention_snapshots ORDER BY target",
    );
    expect(rows.rows.map((row) => [row.target, row.mentions])).toEqual([
      ["them.com", 9],
      ["us.com", 4],
    ]);
  });
});
