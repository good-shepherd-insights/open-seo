import { sortBy } from "remeda";
import { normalizeBacklinksTarget } from "@/server/lib/dataforseo";
import { parseResearchTargetOrThrow } from "@/server/lib/domainUtils";
import { LocalScanStatus } from "@/shared/local-seo";
import { LocalSeoService } from "@/server/features/local-seo/services/LocalSeoService";
import { getKeywords as getLocalKeywords } from "@/server/features/local-seo/repositories/localKeywordQueries";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { ToolRunRepository } from "@/server/features/dashboard/repositories/ToolRunRepository";
import type { BacklinksOverviewResult } from "@/server/features/backlinks/services/backlinksOverviewSchema";
import type { KeywordResearchRow } from "@/types/keywords";
import type { ResearchScope } from "@/shared/researchScope";

// The Overview dashboard shows the top rows of each tool's latest run.
const TOP_ROWS = 5;

const hostKey = (domain: string) =>
  domain
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");

/** Logged after the work it records; a failed write never fails the tool. */
async function quietly(label: string, write: () => Promise<void>) {
  try {
    await write();
  } catch (error) {
    console.error(`dashboard.tool-run.${label} failed:`, error);
  }
}

function recordKeywordResearch(
  input: {
    projectId: string;
    keywords: string[];
    locationCode: number;
    locationName?: string;
  },
  rows: KeywordResearchRow[],
) {
  return quietly("keyword-research", () =>
    ToolRunRepository.recordRun({
      projectId: input.projectId,
      tool: "keyword_research",
      target: input.keywords.join(", "),
      latestOnly: true,
      fields: {
        locationCode: input.locationCode,
        locationName: input.locationName ?? null,
        resultCount: rows.length,
      },
      rows: sortBy(rows, [(row) => row.searchVolume ?? -1, "desc"])
        .slice(0, TOP_ROWS)
        .map((row) => ({
          label: row.keyword,
          searchVolume: row.searchVolume,
          cpc: row.cpc,
          keywordDifficulty: row.keywordDifficulty,
          intent: row.intent,
        })),
    }),
  );
}

function recordDomainOverview(
  input: { projectId: string; scope?: ResearchScope; locationCode: number },
  overview: {
    domain: string;
    organicTraffic: number | null;
    organicKeywords: number | null;
  },
) {
  return quietly("domain-overview", () =>
    ToolRunRepository.recordRun({
      projectId: input.projectId,
      tool: "domain_overview",
      target: overview.domain,
      fields: {
        scope: input.scope ?? null,
        locationCode: input.locationCode,
        organicTraffic: overview.organicTraffic,
        organicKeywords: overview.organicKeywords,
      },
    }),
  );
}

/** The first page of the default keyword list is the domain's top keywords. */
function recordDomainTopKeywords(
  input: {
    projectId: string;
    domain: string;
    scope?: ResearchScope;
    page: number;
    sortMode: string;
    sortOrder: string;
    filters: Record<string, unknown>;
    search?: string;
  },
  keywords: {
    keyword: string;
    position: number | null;
    searchVolume: number | null;
    traffic: number | null;
  }[],
) {
  const isDefaultList =
    input.page === 1 &&
    input.sortMode === "traffic" &&
    input.sortOrder === "desc" &&
    !input.search &&
    Object.values(input.filters).every(
      (value) => value == null || value === "",
    );
  if (!isDefaultList) return Promise.resolve();
  return quietly("domain-keywords", () =>
    ToolRunRepository.recordRun({
      projectId: input.projectId,
      tool: "domain_overview",
      target: parseResearchTargetOrThrow(input.domain, input.scope).hostname,
      rows: keywords.slice(0, TOP_ROWS).map((row) => ({
        label: row.keyword,
        rank: row.position,
        searchVolume: row.searchVolume,
        traffic: row.traffic,
      })),
    }),
  );
}

function recordBacklinksOverview(
  projectId: string,
  overview: BacklinksOverviewResult,
) {
  return quietly("backlinks", async () => {
    await ToolRunRepository.recordRun({
      projectId,
      tool: "backlinks",
      target: overview.displayTarget,
      fields: { scope: overview.scope },
    });
    // A cached overview is the same result again: keep one snapshot of it.
    // Snapshots are written here only, with ISO timestamps.
    const latest = await ToolRunRepository.getLatestBacklinkSnapshot(
      projectId,
      overview.displayTarget,
    );
    if (
      latest &&
      Date.parse(latest.capturedAt) >= Date.parse(overview.fetchedAt)
    )
      return;
    const { summary } = overview;
    await ToolRunRepository.saveBacklinkSnapshot({
      projectId,
      domain: overview.displayTarget,
      rank: summary.rank,
      backlinks: summary.backlinks,
      referringDomains: summary.referringDomains,
      brokenBacklinks: summary.brokenBacklinks,
      newBacklinks: summary.newBacklinks,
      lostBacklinks: summary.lostBacklinks,
      newReferringDomains: summary.newReferringDomains,
      lostReferringDomains: summary.lostReferringDomains,
      backlinksSpamScore: summary.backlinksSpamScore,
    });
  });
}

/** The first page of the default referring-domains list is the top domains. */
function recordTopReferringDomains(
  input: {
    projectId: string;
    target: string;
    scope?: ResearchScope;
    page: number;
    sortField: string;
    sortOrder: string;
    filters: Record<string, unknown>;
  },
  rows: {
    domain: string | null;
    backlinks: number | null;
    rank: number | null;
    spamScore: number | null;
  }[],
) {
  const isDefaultList =
    input.page === 1 &&
    input.sortField === "backlinks" &&
    input.sortOrder === "desc" &&
    Object.values(input.filters).every(
      (value) => value == null || value === "",
    );
  if (!isDefaultList) return Promise.resolve();
  const target = normalizeBacklinksTarget(input.target, { scope: input.scope });
  return quietly("referring-domains", () =>
    ToolRunRepository.recordRun({
      projectId: input.projectId,
      tool: "backlinks",
      target: target.displayTarget,
      fields: { scope: target.scope },
      rows: rows
        .filter((row) => row.domain)
        .slice(0, TOP_ROWS)
        .map((row) => ({
          label: row.domain!,
          backlinks: row.backlinks,
          rank: row.rank,
          spamScore: row.spamScore,
        })),
    }),
  );
}

/**
 * The latest stored run of each research tool for the Overview dashboard.
 * Reads the database only: it never calls a data provider or uses credits.
 */
async function getLatestRuns(projectId: string, projectDomain: string | null) {
  const [keywordRuns, domainRuns, backlinkRuns, competitors] =
    await Promise.all([
      ToolRunRepository.listRuns(projectId, "keyword_research"),
      ToolRunRepository.listRuns(projectId, "domain_overview"),
      ToolRunRepository.listRuns(projectId, "backlinks"),
      ProjectContextRepository.listCompetitors(projectId),
    ]);
  // The Domain overview and Backlinks cards are about the project's own site:
  // a competitor looked up later must not take its place.
  const competitorHosts = new Set(
    competitors.map((competitor) => hostKey(competitor.domain)),
  );
  const ownRun = <T extends { target: string }>(runs: T[]) =>
    (projectDomain
      ? runs.find((run) => hostKey(run.target) === hostKey(projectDomain))
      : runs.find((run) => !competitorHosts.has(hostKey(run.target)))) ?? null;
  const backlinks = ownRun(backlinkRuns);
  const snapshot = backlinks
    ? await ToolRunRepository.getLatestBacklinkSnapshot(
        projectId,
        backlinks.target,
      )
    : null;
  const domainRunFor = (domain: string) =>
    domainRuns.find((run) => hostKey(run.target) === hostKey(domain)) ?? null;
  return {
    keywordResearch: keywordRuns[0] ?? null,
    domainOverview: ownRun(domainRuns),
    competitors: [
      ...(projectDomain ? [{ domain: projectDomain, isProject: true }] : []),
      ...competitors
        .filter(
          (competitor) =>
            !projectDomain ||
            hostKey(competitor.domain) !== hostKey(projectDomain),
        )
        .map((competitor) => ({ domain: competitor.domain, isProject: false })),
    ].map((entry) => ({ ...entry, run: domainRunFor(entry.domain) })),
    backlinks: backlinks && {
      ...backlinks,
      snapshot: snapshot && {
        rank: snapshot.rank,
        backlinks: snapshot.backlinks,
        referringDomains: snapshot.referringDomains,
        backlinksSpamScore: snapshot.backlinksSpamScore,
        capturedAt: snapshot.capturedAt,
      },
    },
  };
}

/**
 * The project's latest finished Local SEO check: each keyword's summary, and
 * the first keyword's grid. Reads stored results only.
 */
async function getLatestLocalSeo(projectId: string) {
  const trackers = await LocalSeoService.listTrackers(projectId);
  const details = await Promise.all(
    trackers.map((tracker) =>
      LocalSeoService.getTracker(projectId, tracker.id),
    ),
  );
  const latest = sortBy(
    details.flatMap((detail) => {
      const check = detail.checks.find(
        (candidate) =>
          candidate.completedAt &&
          (candidate.status === LocalScanStatus.Completed ||
            candidate.status === LocalScanStatus.Partial),
      );
      return check?.completedAt
        ? [{ detail, check, completedAt: check.completedAt }]
        : [];
    }),
    [(entry) => entry.completedAt, "desc"],
  )[0];
  if (!latest) return null;
  const { detail, check } = latest;
  // Archived keywords still name the scans an earlier check ran for them.
  const keywordNames = new Map(
    (await getLocalKeywords(detail.tracker.id, true)).map((keyword) => [
      keyword.id,
      keyword.keyword,
    ]),
  );
  const scans = detail.scans
    .filter((scan) => scan.checkId === check.id)
    .map((scan) => ({
      scanId: scan.id,
      keyword: keywordNames.get(scan.keywordId) ?? "",
      averageRank: scan.summary?.averageRank ?? null,
      top3Percent: scan.summary?.top3Percent ?? null,
      found: scan.summary?.found ?? 0,
      completed: scan.summary?.completed ?? 0,
    }));
  const first = scans[0];
  const grid = first
    ? (await LocalSeoService.getScan(projectId, first.scanId)).points.map(
        (point) => ({
          id: point.id,
          row: point.row,
          col: point.col,
          rank: point.rank,
          status: point.status,
        }),
      )
    : [];
  return {
    trackerId: detail.tracker.id,
    title: detail.tracker.title,
    address: detail.tracker.address,
    gridSize: detail.tracker.gridSize,
    spacingKm: detail.tracker.spacingKm,
    completedAt: latest.completedAt,
    keywords: scans,
    gridKeyword: first?.keyword ?? null,
    grid,
  };
}

export type DashboardLocalSeo = Awaited<ReturnType<typeof getLatestLocalSeo>>;

export type DashboardToolRuns = Awaited<ReturnType<typeof getLatestRuns>>;

export const DashboardToolRunService = {
  recordKeywordResearch,
  recordDomainOverview,
  recordDomainTopKeywords,
  recordBacklinksOverview,
  recordTopReferringDomains,
  getLatestRuns,
  getLatestLocalSeo,
};
