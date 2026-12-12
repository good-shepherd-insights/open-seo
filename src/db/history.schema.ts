import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";

// One table per kind of provider data, filled by its writer in
// src/server/features/history whenever the data is fetched (app, SAM, agents
// or jobs). Rows are dated by captured_at and never overwritten, so each
// table is a queryable history. Keep in step with ./pg/history.schema.ts.

const projectId = () =>
  text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" });

// Labs domain overview, per domain and market.
export const domainSnapshots = sqliteTable(
  "domain_snapshots",
  {
    projectId: projectId(),
    domain: text("domain").notNull(),
    locationCode: integer("location_code").notNull(),
    languageCode: text("language_code").notNull(),
    capturedAt: text("captured_at").notNull(),
    organicTraffic: real("organic_traffic"),
    organicKeywords: integer("organic_keywords"),
    organicTrafficValue: real("organic_traffic_value"),
    organicTop1: integer("organic_top_1"),
    organicTop3: integer("organic_top_3"),
    organicTop10: integer("organic_top_10"),
    paidTraffic: real("paid_traffic"),
    paidKeywords: integer("paid_keywords"),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.domain,
        t.locationCode,
        t.languageCode,
        t.capturedAt,
      ],
    }),
  ],
);

// The keywords a domain ranks for, one row per keyword per fetch.
export const domainKeywordRankings = sqliteTable(
  "domain_keyword_rankings",
  {
    projectId: projectId(),
    domain: text("domain").notNull(),
    keyword: text("keyword").notNull(),
    locationCode: integer("location_code").notNull(),
    languageCode: text("language_code").notNull(),
    capturedAt: text("captured_at").notNull(),
    position: integer("position"),
    url: text("url"),
    searchVolume: integer("search_volume"),
    traffic: real("traffic"),
    cpc: real("cpc"),
    keywordDifficulty: integer("keyword_difficulty"),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.domain,
        t.keyword,
        t.locationCode,
        t.languageCode,
        t.capturedAt,
      ],
    }),
  ],
);

// A domain's pages by estimated organic traffic.
export const domainTopPages = sqliteTable(
  "domain_top_pages",
  {
    projectId: projectId(),
    domain: text("domain").notNull(),
    url: text("url").notNull(),
    locationCode: integer("location_code").notNull(),
    languageCode: text("language_code").notNull(),
    capturedAt: text("captured_at").notNull(),
    traffic: real("traffic"),
    keywords: integer("keywords"),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.domain,
        t.url,
        t.locationCode,
        t.languageCode,
        t.capturedAt,
      ],
    }),
  ],
);

// Keyword volume, cost and difficulty, one row per keyword per fetch.
export const keywordMetricsHistory = sqliteTable(
  "keyword_metrics_history",
  {
    projectId: projectId(),
    keyword: text("keyword").notNull(),
    locationCode: integer("location_code").notNull(),
    // "" for a country-wide figure, else the city or region DataForSEO scoped it to.
    locationName: text("location_name").notNull().default(""),
    languageCode: text("language_code").notNull(),
    capturedAt: text("captured_at").notNull(),
    searchVolume: integer("search_volume"),
    cpc: real("cpc"),
    competition: real("competition"),
    competitionLevel: text("competition_level"),
    keywordDifficulty: integer("keyword_difficulty"),
    intent: text("intent"),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.keyword,
        t.locationCode,
        t.locationName,
        t.languageCode,
        t.capturedAt,
      ],
    }),
  ],
);

// Google's monthly search volume per keyword, as reported on each fetch.
export const keywordMonthlyVolumes = sqliteTable(
  "keyword_monthly_volumes",
  {
    projectId: projectId(),
    keyword: text("keyword").notNull(),
    locationCode: integer("location_code").notNull(),
    locationName: text("location_name").notNull().default(""),
    languageCode: text("language_code").notNull(),
    month: text("month").notNull(),
    searchVolume: integer("search_volume"),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.keyword,
        t.locationCode,
        t.locationName,
        t.languageCode,
        t.month,
        t.capturedAt,
      ],
    }),
  ],
);

// One Google results page as fetched; its results are serp_results rows.
export const serpSnapshots = sqliteTable(
  "serp_snapshots",
  {
    id: text("id").primaryKey(),
    projectId: projectId(),
    keyword: text("keyword").notNull(),
    locationCode: integer("location_code"),
    locationName: text("location_name"),
    languageCode: text("language_code"),
    device: text("device"),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [index("serp_snapshots_keyword_idx").on(t.projectId, t.keyword)],
);

export const serpResults = sqliteTable(
  "serp_results",
  {
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => serpSnapshots.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    type: text("type").notNull(),
    domain: text("domain"),
    url: text("url"),
    title: text("title"),
  },
  (t) => [primaryKey({ columns: [t.snapshotId, t.position] })],
);

// Each backlink seen for a target, one row per link per fetch.
// first_seen and last_seen are DataForSEO's crawl dates.
export const backlinks = sqliteTable(
  "backlinks",
  {
    projectId: projectId(),
    target: text("target").notNull(),
    urlFrom: text("url_from").notNull(),
    urlTo: text("url_to").notNull(),
    domainFrom: text("domain_from"),
    anchor: text("anchor"),
    dofollow: integer("dofollow", { mode: "boolean" }),
    domainFromRank: integer("domain_from_rank"),
    pageFromRank: integer("page_from_rank"),
    spamScore: integer("spam_score"),
    firstSeen: text("first_seen"),
    lastSeen: text("last_seen"),
    lostDate: text("lost_date"),
    isLost: integer("is_lost", { mode: "boolean" }),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.projectId, t.target, t.urlFrom, t.urlTo, t.capturedAt],
    }),
  ],
);

// Each domain linking to a target, one row per domain per fetch.
export const referringDomains = sqliteTable(
  "referring_domains",
  {
    projectId: projectId(),
    target: text("target").notNull(),
    domain: text("domain").notNull(),
    backlinks: integer("backlinks"),
    rank: integer("rank"),
    spamScore: integer("spam_score"),
    firstSeen: text("first_seen"),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.target, t.domain, t.capturedAt] }),
  ],
);

// Google Maps results for a keyword and area, one row per place per fetch.
export const localSerpResults = sqliteTable(
  "local_serp_results",
  {
    projectId: projectId(),
    keyword: text("keyword").notNull(),
    area: text("area").notNull(),
    capturedAt: text("captured_at").notNull(),
    rank: integer("rank").notNull(),
    cid: text("cid"),
    title: text("title"),
    domain: text("domain"),
    category: text("category"),
    rating: real("rating"),
    reviewCount: integer("review_count"),
  },
  (t) => [
    primaryKey({
      columns: [t.projectId, t.keyword, t.area, t.capturedAt, t.rank],
    }),
  ],
);

// A Google Business Profile as fetched.
export const businessProfileSnapshots = sqliteTable(
  "business_profile_snapshots",
  {
    projectId: projectId(),
    cid: text("cid").notNull(),
    capturedAt: text("captured_at").notNull(),
    placeId: text("place_id"),
    title: text("title"),
    category: text("category"),
    rating: real("rating"),
    reviewCount: integer("review_count"),
    isClaimed: integer("is_claimed", { mode: "boolean" }),
    phone: text("phone"),
    website: text("website"),
    address: text("address"),
    latitude: real("latitude"),
    longitude: real("longitude"),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.cid, t.capturedAt] })],
);

// Each question on a business profile, with its answer, per fetch.
export const businessQuestions = sqliteTable(
  "business_questions",
  {
    projectId: projectId(),
    questionId: text("question_id").notNull(),
    cid: text("cid"),
    question: text("question"),
    author: text("author"),
    askedAt: text("asked_at"),
    answer: text("answer"),
    answeredAt: text("answered_at"),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.questionId, t.capturedAt] })],
);

// Each post (update, offer, event) on a business profile, per fetch.
export const businessPosts = sqliteTable(
  "business_posts",
  {
    projectId: projectId(),
    postKey: text("post_key").notNull(),
    cid: text("cid"),
    postedAt: text("posted_at"),
    text: text("text"),
    url: text("url"),
    capturedAt: text("captured_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.postKey, t.capturedAt] })],
);

// Search Console URL inspections, one row per URL per inspection.
export const urlInspections = sqliteTable(
  "url_inspections",
  {
    projectId: projectId(),
    url: text("url").notNull(),
    inspectedAt: text("inspected_at").notNull(),
    verdict: text("verdict"),
    coverageState: text("coverage_state"),
    indexingState: text("indexing_state"),
    pageFetchState: text("page_fetch_state"),
    robotsTxtState: text("robots_txt_state"),
    lastCrawlTime: text("last_crawl_time"),
    googleCanonical: text("google_canonical"),
    userCanonical: text("user_canonical"),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.url, t.inspectedAt] })],
);

// AI answer mentions of a brand or domain per AI platform, per fetch.
export const aiMentionSnapshots = sqliteTable(
  "ai_mention_snapshots",
  {
    projectId: projectId(),
    target: text("target").notNull(),
    platform: text("platform").notNull(),
    locationCode: integer("location_code").notNull(),
    languageCode: text("language_code").notNull(),
    capturedAt: text("captured_at").notNull(),
    mentions: integer("mentions"),
    aiSearchVolume: integer("ai_search_volume"),
    impressions: integer("impressions"),
  },
  (t) => [
    primaryKey({
      columns: [
        t.projectId,
        t.target,
        t.platform,
        t.locationCode,
        t.languageCode,
        t.capturedAt,
      ],
    }),
  ],
);
