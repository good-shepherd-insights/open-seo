import { beforeEach, describe, expect, it, vi } from "vitest";
import { REFRESH_HEADER, SAVED_ONLY_HEADER } from "@/shared/saved-results";
import { savedResult } from "./savedResult";

const { getNewest, request } = vi.hoisted(() => ({
  getNewest: vi.fn<() => Promise<unknown>>(),
  request: { headers: new Headers() },
}));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => request }));
vi.mock("@/server/features/saved-results/SavedResultRepository", () => ({
  SavedResultRepository: { getNewest, save: vi.fn(async () => {}) },
}));
// The real one reaches Workers bindings; a Refresh runs fetch through it.
vi.mock("@/server/lib/r2-cache", () => ({
  skipCacheWrittenBefore: (_since: string, run: () => Promise<unknown>) =>
    run(),
}));
// Buying goes through here: it calls fetch, so a buy shows as a fetch call.
vi.mock("@/server/lib/dataforseo/reported-market", () => ({
  watchReportedMarket: async (run: () => Promise<unknown>) => ({
    result: await run(),
    market: null,
  }),
}));

beforeEach(() => {
  getNewest.mockResolvedValue(null);
  request.headers = new Headers({ [SAVED_ONLY_HEADER]: "1" });
});

describe("savedResult", () => {
  it("never buys on a saved-only open with nothing saved", async () => {
    const fetch = vi.fn(async () => ({ rows: [] }));

    await expect(
      savedResult({
        kind: "overview",
        context: { projectId: "p1", organizationId: "o1" },
        target: "example.com",
        request: "key",
        fetch,
      }),
    ).rejects.toMatchObject({ code: "NOT_SAVED" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("opens a saved result without buying", async () => {
    // A submit or Run: allowed to buy (no saved-only header), not a Refresh.
    request.headers = new Headers();
    getNewest.mockResolvedValue({
      payload: { rows: [{ keyword: "plumber" }] },
      fetchedAt: "2026-12-21T06:04:00.000Z",
      locationCode: 2840,
      locationName: "United States",
    });
    const fetch = vi.fn(async () => ({ rows: [] }));

    const result = await savedResult({
      kind: "overview",
      context: { projectId: "p1", organizationId: "o1" },
      target: "example.com",
      request: "key",
      fetch,
    });

    expect(
      fetch,
      "a saved result is opened, not bought",
    ).not.toHaveBeenCalled();
    expect(result).toEqual({
      rows: [{ keyword: "plumber" }],
      savedAt: "2026-12-21T06:04:00.000Z",
      savedArea: { locationCode: 2840, locationName: "United States" },
    });
    expect(getNewest).toHaveBeenCalledWith("p1", ["key"]);
  });

  it("buys again on a Refresh even with a saved result", async () => {
    request.headers = new Headers({ [REFRESH_HEADER]: "1" });
    getNewest.mockResolvedValue({
      payload: { rows: [{ keyword: "plumber" }] },
      fetchedAt: "2026-12-21T06:04:00.000Z",
      locationCode: 2840,
      locationName: "United States",
    });
    const fetch = vi.fn(async () => ({ rows: [{ keyword: "plumber" }] }));

    await savedResult({
      kind: "overview",
      context: { projectId: "p1", organizationId: "o1" },
      target: "example.com",
      request: "key",
      fetch,
    });

    expect(fetch, "a Refresh buys the result again").toHaveBeenCalledTimes(1);
    expect(getNewest).not.toHaveBeenCalled();
  });
});
