import { executeInBatches } from "@/db/runBatch";
import {
  aiMentionSnapshots,
  backlinks,
  businessPosts,
  businessProfileSnapshots,
  businessQuestions,
  domainKeywordRankings,
  domainSnapshots,
  domainTopPages,
  keywordMetricsHistory,
  keywordMonthlyVolumes,
  localSerpResults,
  referringDomains,
  serpResults,
  serpSnapshots,
  urlInspections,
} from "@/db/schema";
import {
  normalizeAdsKeyword,
  normalizeKeywordOverview,
  type KeywordMetricRow,
} from "@/server/lib/dataforseo/keyword-metrics";
import type {
  LabsKeywordDataItem,
  DomainRankedKeywordItem,
  RelevantPagesItem,
} from "@/server/lib/dataforseo/labs";
import type { AdsKeywordItem } from "@/server/lib/dataforseo/google-ads";
import type {
  BacklinksItem,
  ReferringDomainItem,
} from "@/server/lib/dataforseo/backlinks";
import type { SerpLiveItem } from "@/server/lib/dataforseo/serp";
import type { LlmAggregatedTotal } from "@/server/lib/dataforseoLlmSchemas";
import type { LlmTarget } from "@/server/lib/dataforseo/shared";

// The writers for provider data: each turns one fetched result into rows of
// its history table (src/db/history.schema.ts). They run from the shared
// DataForSEO client (client.ts), so every fetch is kept whoever made it.

type Market = { locationCode: number; languageCode: string };

const now = () => new Date().toISOString();

function read(source: unknown, ...path: string[]): unknown {
  let value = source;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = Object.getOwnPropertyDescriptor(value, key)?.value;
  }
  return value;
}
const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const int = (value: unknown) => {
  const n = num(value);
  return n === null ? null : Math.round(n);
};
const str = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : null;
const bool = (value: unknown) => (typeof value === "boolean" ? value : null);

export async function keepDomainOverview(
  projectId: string,
  input: Market & { target: string },
  items: { metrics?: unknown }[],
) {
  const organic = read(items[0], "metrics", "organic");
  const paid = read(items[0], "metrics", "paid");
  if (organic === undefined) return;
  const top3 =
    (int(read(organic, "pos_1")) ?? 0) + (int(read(organic, "pos_2_3")) ?? 0);
  await executeInBatches(
    [
      {
        projectId,
        domain: input.target,
        locationCode: input.locationCode,
        languageCode: input.languageCode,
        capturedAt: now(),
        organicTraffic: num(read(organic, "etv")),
        organicKeywords: int(read(organic, "count")),
        organicTrafficValue: num(read(organic, "estimated_paid_traffic_cost")),
        organicTop1: int(read(organic, "pos_1")),
        organicTop3: top3,
        organicTop10: top3 + (int(read(organic, "pos_4_10")) ?? 0),
        paidTraffic: num(read(paid, "etv")),
        paidKeywords: int(read(paid, "count")),
      },
    ],
    (tx, row) => tx.insert(domainSnapshots).values(row).onConflictDoNothing(),
  );
}

export async function keepRankedKeywords(
  projectId: string,
  input: Market & { target: string },
  page: { items: DomainRankedKeywordItem[] },
) {
  const capturedAt = now();
  const rows = page.items.flatMap((item) => {
    const keyword = item.keyword_data?.keyword ?? item.keyword;
    if (!keyword) return [];
    const serp = item.ranked_serp_element;
    const serpItem = serp?.serp_item;
    return [
      {
        projectId,
        domain: input.target,
        keyword,
        locationCode: input.locationCode,
        languageCode: input.languageCode,
        capturedAt,
        position: int(serpItem?.rank_absolute ?? serp?.rank_absolute),
        url: str(serpItem?.url ?? serp?.url),
        searchVolume: int(item.keyword_data?.keyword_info?.search_volume),
        traffic: num(serpItem?.etv ?? serp?.etv),
        cpc: num(item.keyword_data?.keyword_info?.cpc),
        keywordDifficulty: int(
          item.keyword_data?.keyword_properties?.keyword_difficulty,
        ),
      },
    ];
  });
  await executeInBatches(rows, (tx, row) =>
    tx.insert(domainKeywordRankings).values(row).onConflictDoNothing(),
  );
}

export async function keepTopPages(
  projectId: string,
  input: Market & { target: string },
  page: { items: RelevantPagesItem[] },
) {
  const capturedAt = now();
  const rows = page.items.flatMap((item) =>
    item.page_address
      ? [
          {
            projectId,
            domain: input.target,
            url: item.page_address,
            locationCode: input.locationCode,
            languageCode: input.languageCode,
            capturedAt,
            traffic: num(item.metrics?.organic?.etv),
            keywords: int(item.metrics?.organic?.count),
          },
        ]
      : [],
  );
  await executeInBatches(rows, (tx, row) =>
    tx.insert(domainTopPages).values(row).onConflictDoNothing(),
  );
}

async function keepKeywordMetrics(
  projectId: string,
  market: Market,
  metrics: KeywordMetricRow[],
) {
  const capturedAt = now();
  const base = { projectId, ...market, capturedAt };
  await executeInBatches(metrics, (tx, row) =>
    tx
      .insert(keywordMetricsHistory)
      .values({
        ...base,
        keyword: row.keyword,
        searchVolume: row.searchVolume,
        cpc: row.cpc,
        competition: row.competition,
        competitionLevel: row.competitionLevel,
        keywordDifficulty: row.keywordDifficulty,
        intent: row.intent,
      })
      .onConflictDoNothing(),
  );
  const months = metrics.flatMap((row) =>
    row.monthlySearches
      .filter((entry) => entry.year > 0 && entry.month > 0)
      .map((entry) => ({
        ...base,
        keyword: row.keyword,
        month: `${entry.year}-${String(entry.month).padStart(2, "0")}`,
        searchVolume: entry.searchVolume,
      })),
  );
  await executeInBatches(months, (tx, row) =>
    tx
      .insert(keywordMonthlyVolumes)
      .values(row)
      .onConflictDoUpdate({
        target: [
          keywordMonthlyVolumes.projectId,
          keywordMonthlyVolumes.keyword,
          keywordMonthlyVolumes.locationCode,
          keywordMonthlyVolumes.languageCode,
          keywordMonthlyVolumes.month,
        ],
        set: { searchVolume: row.searchVolume, capturedAt: row.capturedAt },
      }),
  );
}

/** Labs keyword items: overview, suggestions and ideas share this shape. */
export async function keepLabsKeywords(
  projectId: string,
  input: Market,
  items: LabsKeywordDataItem[],
) {
  await keepKeywordMetrics(
    projectId,
    input,
    items.flatMap((item) =>
      item.keyword ? [normalizeKeywordOverview(item, item.keyword)] : [],
    ),
  );
}

/** related_keywords wraps each keyword's data one level deeper. */
export async function keepRelatedKeywords(
  projectId: string,
  input: Market,
  items: { keyword_data?: LabsKeywordDataItem | null }[],
) {
  await keepLabsKeywords(
    projectId,
    input,
    items.flatMap((item) => (item.keyword_data ? [item.keyword_data] : [])),
  );
}

export async function keepAdsKeywords(
  projectId: string,
  input: Market & { locationName?: string },
  items: AdsKeywordItem[],
) {
  // shortcut: city-level volumes are not kept, since the table keys markets by location code; add a location_name column when they are needed.
  if (input.locationName) return;
  await keepKeywordMetrics(
    projectId,
    input,
    items.flatMap((item) =>
      item.keyword ? [normalizeAdsKeyword(item, item.keyword)] : [],
    ),
  );
}

export async function keepSerp(
  projectId: string,
  query: {
    keyword: string;
    locationCode?: number;
    locationName?: string;
    languageCode?: string;
    device?: string;
  },
  items: SerpLiveItem[],
) {
  const id = crypto.randomUUID();
  await executeInBatches(
    [
      {
        id,
        projectId,
        keyword: query.keyword,
        locationCode: query.locationCode ?? null,
        locationName: query.locationName ?? null,
        languageCode: query.languageCode ?? null,
        device: query.device ?? "desktop",
        capturedAt: now(),
      },
    ],
    (tx, row) => tx.insert(serpSnapshots).values(row),
  );
  const rows = items.flatMap((item) => {
    const position = int(item.rank_absolute);
    return position === null
      ? []
      : [
          {
            snapshotId: id,
            position,
            type: item.type,
            domain: str(item.domain),
            url: str(item.url),
            title: str(item.title),
          },
        ];
  });
  await executeInBatches(rows, (tx, row) =>
    tx.insert(serpResults).values(row).onConflictDoNothing(),
  );
}

export async function keepBacklinks(
  projectId: string,
  input: { target: string },
  page: { items: BacklinksItem[] },
) {
  const capturedAt = now();
  const rows = page.items.flatMap((item) =>
    item.url_from && item.url_to
      ? [
          {
            projectId,
            target: input.target,
            urlFrom: item.url_from,
            urlTo: item.url_to,
            domainFrom: str(item.domain_from),
            anchor: str(item.anchor),
            dofollow: bool(item.dofollow),
            domainFromRank: int(item.domain_from_rank),
            pageFromRank: int(item.page_from_rank),
            spamScore: int(
              item.backlink_spam_score ?? item.backlinks_spam_score,
            ),
            firstSeen: str(item.first_seen),
            lastSeen: str(item.last_seen),
            lostDate: str(item.lost_date),
            isLost: bool(item.is_lost),
            capturedAt,
          },
        ]
      : [],
  );
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(backlinks)
      .values(row)
      .onConflictDoUpdate({
        target: [
          backlinks.projectId,
          backlinks.target,
          backlinks.urlFrom,
          backlinks.urlTo,
        ],
        set: {
          domainFrom: row.domainFrom,
          anchor: row.anchor,
          dofollow: row.dofollow,
          domainFromRank: row.domainFromRank,
          pageFromRank: row.pageFromRank,
          spamScore: row.spamScore,
          firstSeen: row.firstSeen,
          lastSeen: row.lastSeen,
          lostDate: row.lostDate,
          isLost: row.isLost,
          capturedAt: row.capturedAt,
        },
      }),
  );
}

export async function keepReferringDomains(
  projectId: string,
  input: { target: string },
  page: { items: ReferringDomainItem[] },
) {
  const capturedAt = now();
  const rows = page.items.flatMap((item) =>
    item.domain
      ? [
          {
            projectId,
            target: input.target,
            domain: item.domain,
            backlinks: int(item.backlinks),
            rank: int(item.rank),
            spamScore: int(item.backlinks_spam_score),
            firstSeen: str(item.first_seen),
            capturedAt,
          },
        ]
      : [],
  );
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(referringDomains)
      .values(row)
      .onConflictDoUpdate({
        target: [
          referringDomains.projectId,
          referringDomains.target,
          referringDomains.domain,
        ],
        set: {
          backlinks: row.backlinks,
          rank: row.rank,
          spamScore: row.spamScore,
          firstSeen: row.firstSeen,
          capturedAt: row.capturedAt,
        },
      }),
  );
}

export async function keepLocalSerp(
  projectId: string,
  input: {
    keyword: string;
    locationCoordinate?: string;
    locationName?: string;
  },
  items: Record<string, unknown>[],
) {
  const capturedAt = now();
  const area = input.locationName ?? input.locationCoordinate ?? "";
  const rows = items.flatMap((item) => {
    const rank = int(item.rank_absolute ?? item.rank_group);
    return rank === null
      ? []
      : [
          {
            projectId,
            keyword: input.keyword,
            area,
            capturedAt,
            rank,
            cid: str(item.cid),
            title: str(item.title),
            domain: str(item.domain),
            category: str(item.category),
            rating: num(read(item, "rating", "value")),
            reviewCount: int(read(item, "rating", "votes_count")),
          },
        ];
  });
  await executeInBatches(rows, (tx, row) =>
    tx.insert(localSerpResults).values(row).onConflictDoNothing(),
  );
}

/** my_business_info and business_listings both return profile items. */
export async function keepBusinessProfiles(
  projectId: string,
  _input: unknown,
  data: Record<string, unknown> | Record<string, unknown>[] | null,
) {
  const capturedAt = now();
  const items = data === null ? [] : Array.isArray(data) ? data : [data];
  const rows = items.flatMap((item) => {
    const cid = str(item.cid);
    return cid
      ? [
          {
            projectId,
            cid,
            capturedAt,
            placeId: str(item.place_id),
            title: str(item.title),
            category: str(item.category),
            rating: num(read(item, "rating", "value")),
            reviewCount: int(read(item, "rating", "votes_count")),
            isClaimed: bool(item.is_claimed),
            phone: str(item.phone),
            website: str(item.url),
            address: str(item.address),
            latitude: num(item.latitude),
            longitude: num(item.longitude),
          },
        ]
      : [];
  });
  await executeInBatches(rows, (tx, row) =>
    tx.insert(businessProfileSnapshots).values(row).onConflictDoNothing(),
  );
}

export async function keepBusinessQuestions(
  projectId: string,
  _input: unknown,
  items: Record<string, unknown>[],
) {
  const seenAt = now();
  const rows = items.flatMap((item) => {
    const questionId = str(item.question_id);
    if (!questionId) return [];
    const answer = read(item, "items", "0");
    return [
      {
        projectId,
        questionId,
        cid: str(item.cid),
        question: str(item.question_text) ?? str(item.original_question_text),
        author: str(item.profile_name),
        askedAt: str(item.timestamp),
        answer: str(read(answer, "answer_text")),
        answeredAt: str(read(answer, "timestamp")),
        firstSeenAt: seenAt,
        lastSeenAt: seenAt,
      },
    ];
  });
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(businessQuestions)
      .values(row)
      .onConflictDoUpdate({
        target: [businessQuestions.projectId, businessQuestions.questionId],
        set: {
          question: row.question,
          answer: row.answer,
          answeredAt: row.answeredAt,
          lastSeenAt: row.lastSeenAt,
        },
      }),
  );
}

/** One row per AI platform DataForSEO reports for the target. */
export async function keepAiMentions(
  projectId: string,
  input: Market & { target: LlmTarget },
  total: LlmAggregatedTotal,
) {
  const capturedAt = now();
  const target =
    "domain" in input.target ? input.target.domain : input.target.keyword;
  const rows = (total.platform ?? []).flatMap((group) =>
    group.key
      ? [
          {
            projectId,
            target,
            platform: group.key,
            locationCode: input.locationCode,
            languageCode: input.languageCode,
            capturedAt,
            mentions: int(group.mentions),
            aiSearchVolume: int(group.ai_search_volume),
            impressions: int(group.impressions),
          },
        ]
      : [],
  );
  await executeInBatches(rows, (tx, row) =>
    tx.insert(aiMentionSnapshots).values(row).onConflictDoNothing(),
  );
}

export async function keepUrlInspections(
  projectId: string,
  inspections: {
    url: string;
    result: {
      indexStatusResult?: {
        verdict?: string;
        coverageState?: string;
        indexingState?: string;
        pageFetchState?: string;
        robotsTxtState?: string;
        lastCrawlTime?: string;
        googleCanonical?: string;
        userCanonical?: string;
      };
    } | null;
  }[],
) {
  const inspectedAt = now();
  const rows = inspections.flatMap(({ url, result }) => {
    const status = result?.indexStatusResult;
    return status
      ? [
          {
            projectId,
            url,
            inspectedAt,
            verdict: status.verdict ?? null,
            coverageState: status.coverageState ?? null,
            indexingState: status.indexingState ?? null,
            pageFetchState: status.pageFetchState ?? null,
            robotsTxtState: status.robotsTxtState ?? null,
            lastCrawlTime: status.lastCrawlTime ?? null,
            googleCanonical: status.googleCanonical ?? null,
            userCanonical: status.userCanonical ?? null,
          },
        ]
      : [];
  });
  await executeInBatches(rows, (tx, row) =>
    tx.insert(urlInspections).values(row).onConflictDoNothing(),
  );
}

/** Profile posts, keyed by their link (or date and text when they have none). */
export async function keepBusinessPosts(
  projectId: string,
  cid: string | null,
  items: unknown[],
) {
  const seenAt = now();
  const rows = items.flatMap((item) => {
    const postedAt =
      str(read(item, "timestamp")) ?? str(read(item, "post_date"));
    const text = str(read(item, "post_text")) ?? str(read(item, "snippet"));
    const url = str(read(item, "url"));
    const postKey =
      url ?? (postedAt || text ? `${postedAt ?? ""}|${text ?? ""}` : null);
    return postKey
      ? [
          {
            projectId,
            postKey,
            cid,
            postedAt,
            text,
            url,
            firstSeenAt: seenAt,
            lastSeenAt: seenAt,
          },
        ]
      : [];
  });
  await executeInBatches(rows, (tx, row) =>
    tx
      .insert(businessPosts)
      .values(row)
      .onConflictDoUpdate({
        target: [businessPosts.projectId, businessPosts.postKey],
        set: { text: row.text, lastSeenAt: row.lastSeenAt },
      }),
  );
}
