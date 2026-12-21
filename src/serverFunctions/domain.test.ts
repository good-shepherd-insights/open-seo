import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { getDomainKeywordsPage, getDomainPagesPage } from "./domain";

const row = (keyword: string, position: number, traffic: number) => ({
  keyword,
  position,
  traffic,
  searchVolume: null,
  cpc: null,
  url: null,
  relativeUrl: null,
  keywordDifficulty: null,
});
const { savedResult, getKeywordsPage, getPagesPage } = vi.hoisted(() => ({
  savedResult: vi.fn(
    (input: { request: unknown; fetch: () => Promise<unknown> }) =>
      input.fetch(),
  ),
  getKeywordsPage: vi.fn(),
  getPagesPage: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/server/features/saved-results/savedResult", () => ({
  savedResult,
}));
vi.mock("@/server/features/domain/services/DomainService", () => ({
  DomainService: { getKeywordsPage, getPagesPage },
  overviewRequestKey: vi.fn(),
}));
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: z.ZodType) => ({
        handler:
          (handler: (input: { data: unknown; context: object }) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                projectId: "p1",
                organizationId: "o1",
                project: { locationCode: 2840, languageCode: "en" },
              },
            }),
      }),
    }),
  }),
}));

const page = (url: string, keywords: number) => ({
  page: url,
  relativePath: null,
  organicTraffic: null,
  keywords,
});

describe("getDomainKeywordsPage", () => {
  it("filters, sorts and pages the saved list without a paid call of its own", async () => {
    getKeywordsPage.mockResolvedValue({
      domain: "example.com",
      page: 1,
      pageSize: 50,
      totalCount: 9000,
      hasMore: true,
      keywords: [row("a", 3, 90), row("b", 14, 50), row("c", 22, 10)],
      fetchedAt: "2026-12-01T00:00:00.000Z",
    });
    const request = { projectId: crypto.randomUUID(), domain: "example.com" };

    await getDomainKeywordsPage({ data: request });
    const view = await getDomainKeywordsPage({
      data: {
        ...request,
        sortMode: "rank",
        sortOrder: "desc",
        filters: { minRank: 11, maxRank: 30 },
      },
    });

    // One saved list serves every view; the only fetch is the plain Run's.
    const [first, second] = savedResult.mock.calls.map(([input]) => input);
    expect(second?.request).toEqual(first?.request);
    for (const [input] of getKeywordsPage.mock.calls)
      expect(input).toMatchObject({
        page: 1,
        sortMode: "traffic",
        sortOrder: "desc",
        filters: {},
      });
    expect(view.keywords.map((k) => k.keyword)).toEqual(["c", "b"]);
    expect(view).toMatchObject({ totalCount: 2, hasMore: false });
  });

  it("filters and sorts the saved page list without a paid call of its own", async () => {
    getPagesPage.mockResolvedValue({
      domain: "example.com",
      page: 1,
      pageSize: 50,
      totalCount: 900,
      hasMore: true,
      pages: [
        page("https://example.com/a", 5),
        page("https://example.com/b", 9),
      ],
      fetchedAt: "2026-12-01T00:00:00.000Z",
    });
    const request = { projectId: crypto.randomUUID(), domain: "example.com" };

    await getDomainPagesPage({ data: request });
    const view = await getDomainPagesPage({
      data: {
        ...request,
        page: 2,
        sortMode: "keywords",
        sortOrder: "asc",
        filters: { minVol: 6 },
      },
    });

    const [first, second] = savedResult.mock.calls.map(([input]) => input);
    expect(second?.request).toEqual(first?.request);
    for (const [input] of getPagesPage.mock.calls)
      expect(input).toMatchObject({
        page: 1,
        sortMode: "traffic",
        filters: {},
      });
    expect(view).toMatchObject({ page: 2, totalCount: 1, pages: [] });
  });
});
