import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  getBacklinksReferringDomains,
  getBacklinksRows,
  getBacklinksTopPages,
} from "./backlinks";

const {
  savedResult,
  profileBacklinksPage,
  profileReferringDomainsPage,
  profileTopPagesPage,
} = vi.hoisted(() => ({
  savedResult: vi.fn(
    (input: { request: unknown; fetch: () => Promise<unknown> }) =>
      input.fetch(),
  ),
  profileBacklinksPage: vi.fn(async () => ({ rows: [] })),
  profileReferringDomainsPage: vi.fn(async () => ({ rows: [] })),
  profileTopPagesPage: vi.fn(async () => ({ rows: [] })),
}));
vi.mock("@/server/features/saved-results/savedResult", () => ({
  savedResult,
}));
vi.mock("@/server/features/backlinks/services/BacklinksService", () => ({
  BacklinksService: {
    profileBacklinksPage,
    profileReferringDomainsPage,
    profileTopPagesPage,
  },
}));
vi.mock("@/server/features/dashboard/services/DashboardToolRunService", () => ({
  DashboardToolRunService: {},
}));
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: z.ZodType) => ({
        handler:
          (handler: (input: { data: unknown; context: object }) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({ data: schema.parse(data), context: {} }),
      }),
    }),
  }),
}));

describe("getBacklinksRows", () => {
  it("saves one run under a key that paging, sort and filters never change", async () => {
    const request = { projectId: "p1", target: "example.com" };
    await getBacklinksRows({ data: { ...request, page: 1, pageSize: 50 } });
    await getBacklinksRows({
      data: {
        ...request,
        page: 3,
        pageSize: 200,
        sortField: "rank",
        sortOrder: "asc",
        filters: { linkType: "dofollow" },
        mode: "one_per_domain",
        hideSpam: true,
      },
    });

    const [first, second] = savedResult.mock.calls.map(([input]) => input);
    expect(first?.request).toEqual(second?.request);
    // Every link, spam included, so the client can derive each view.
    expect(profileBacklinksPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        page: 1,
        pageSize: 1000,
        filters: {},
        mode: "as_is",
        hideSpam: false,
      }),
      {},
      { hideSpam: false },
    );
  });
});

describe.each([
  {
    name: "getBacklinksTopPages",
    call: getBacklinksTopPages,
    provider: profileTopPagesPage,
    options: [],
  },
  {
    name: "getBacklinksReferringDomains",
    call: getBacklinksReferringDomains,
    provider: profileReferringDomainsPage,
    options: [{ hideSpam: false }],
  },
])("$name", ({ call, provider, options }) => {
  it("reads one default run whatever the sort and filters", async () => {
    const request = { projectId: "p1", target: "example.com" };
    const sorted = {
      ...request,
      sortField: "rank" as const,
      sortOrder: "asc" as const,
      filters: { include: "blog", minBacklinks: 2 },
    };
    await call({ data: request });
    await call({ data: sorted });
    const [plain, chosen] = savedResult.mock.calls.map(([input]) => input);
    expect(chosen?.request).toEqual(plain?.request);
    expect(provider.mock.lastCall).toEqual([
      expect.objectContaining({
        sortField: "backlinks",
        sortOrder: "desc",
        filters: {},
      }),
      {},
      ...options,
    ]);
  });
});
