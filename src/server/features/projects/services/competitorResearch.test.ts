import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchLiveSerp, fetchLocations, resolveGotoUrls } = vi.hoisted(() => ({
  resolveGotoUrls: vi.fn<
    (input: { gotoUrls: string[] }) => Promise<{
      data: Map<string, string>;
      billing: { costUsd: number };
    }>
  >(),
  fetchLiveSerp: vi.fn<(input: { keyword: string }) => Promise<unknown>>(),
  fetchLocations: vi.fn<(country: string) => Promise<unknown>>(),
}));
vi.mock("@/server/lib/dataforseo/serp", () => ({ fetchLiveSerp }));
vi.mock("@/server/lib/dataforseo/appendix", () => ({ resolveGotoUrls }));
vi.mock("@/server/lib/dataforseo/serp-locations", () => ({
  fetchSerpLocationsForCountry: fetchLocations,
}));

import { competitorSearchSchema, findCandidates } from "./competitorResearch";
import { AppError } from "@/server/lib/errors";
import { DataforseoChargedTaskError } from "@/server/lib/dataforseo/envelope";
import { COMPETITOR_RESEARCH } from "@/shared/competitor-research";
import {
  business,
  item,
  market,
  outage,
  pin,
  resolved,
  serp,
  timeout,
} from "./competitorResearchTestFixtures";

const find = (spend = vi.fn(), area: string | null = business.area) =>
  findCandidates({ ...business, area }, "saved.com", market, spend);
const keywords = () => fetchLiveSerp.mock.calls.map(([input]) => input.keyword);
const domains = (found: { candidates: { domain: string }[] }) =>
  found.candidates.map(({ domain }) => domain);

// One pick call's answer.
beforeEach(() => {
  fetchLiveSerp.mockResolvedValue(serp([]));
  fetchLocations.mockResolvedValue([
    { locationName: "Gaithersburg,Maryland,United States" },
  ]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("findCandidates", () => {
  it("finds map-pack sites behind their links, in one lookup for every search", async () => {
    fetchLiveSerp
      .mockResolvedValueOnce(serp([pin("a"), item("rival.com")]))
      .mockResolvedValueOnce(
        serp([pin("b"), pin("a"), item(null, "local_pack")]),
      );
    resolveGotoUrls.mockResolvedValue(
      resolved({ a: "https://mapshop.com/contact" }),
    );
    const spend = vi.fn();

    expect(domains(await find(spend))).toEqual(["mapshop.com", "rival.com"]);
    expect(resolveGotoUrls.mock.calls).toEqual([
      [
        {
          gotoUrls: [
            "https://google.com/goto?url=a",
            "https://google.com/goto?url=b",
          ],
        },
      ],
    ]);
    expect(spend.mock.calls).toEqual([[0.002], [0.002], [0.001]]);
  });

  it("fails the run when the map-pack link lookup fails", async () => {
    fetchLiveSerp.mockResolvedValue(serp([pin("a")]));
    resolveGotoUrls.mockRejectedValue(new Error("converter down"));

    await expect(find()).rejects.toThrow("converter down");
  });

  it("removes the own domain, its subdomains and hosts we can't research", async () => {
    fetchLiveSerp.mockResolvedValue(
      serp([
        item("saved.com"),
        item("blog.saved.com"),
        item("my_site.com"),
        item("rival.com"),
      ]),
    );

    expect(domains(await find())).toEqual(["rival.com"]);
  });

  it("keeps the first candidate per domain across searches", async () => {
    fetchLiveSerp
      .mockResolvedValueOnce(serp([{ ...item("rival.com"), title: "First" }]))
      .mockResolvedValueOnce(serp([{ ...item("rival.com"), title: "Later" }]));

    expect((await find()).candidates).toEqual([
      {
        domain: "rival.com",
        title: "First",
        description: "rival.com description",
      },
    ]);
  });

  it("searches the local templates for each service name and the provider's place", async () => {
    expect((await find()).area).toBe("Gaithersburg, Maryland");

    expect(fetchLocations).toHaveBeenCalledExactlyOnceWith("us");
    expect(fetchLiveSerp.mock.calls.map(([input]) => input)).toEqual(
      business.services.flatMap((service) =>
        COMPETITOR_RESEARCH.queries.local.map((query) => ({
          keyword: query
            .replace("{service}", service)
            .replace("{area}", "Gaithersburg, Maryland"),
          ...market,
          depth: COMPETITOR_RESEARCH.resultsPerSearch,
        })),
      ),
    );
    expect(keywords()).toEqual([
      "plumber Gaithersburg, Maryland",
      "pipe repair Gaithersburg, Maryland",
    ]);
  });

  it("searches a repeated service name once", async () => {
    await findCandidates(
      { services: ["plumber", "plumber"], area: null },
      "saved.com",
      market,
      vi.fn(),
    );

    expect(keywords()).toEqual(["plumber"]);
  });

  it("refuses more service names than config allows", () => {
    const services = Array.from(
      { length: COMPETITOR_RESEARCH.serviceNames + 1 },
      (_, n) => `service ${n}`,
    );

    expect(
      competitorSearchSchema.safeParse({ services, area: null }).success,
    ).toBe(false);
  });

  it.each([
    { case: "serves the whole country", area: null },
    {
      case: "names a place the provider does not target",
      area: "East Coast USA",
    },
  ])(
    "searches the national templates when the business $case",
    async ({ area }) => {
      expect((await find(vi.fn(), area)).area).toBeNull();

      expect(keywords()).toEqual(
        business.services.flatMap((service) =>
          COMPETITOR_RESEARCH.queries.national.map((query) =>
            query.replace("{service}", service),
          ),
        ),
      );
      // A local template with no area would search "plumber ".
      expect(keywords()).toEqual(["plumber", "pipe repair"]);
    },
  );

  it("fails before any search when the place lookup fails", async () => {
    fetchLocations.mockRejectedValue(new Error("locations down"));

    await expect(find()).rejects.toThrow("locations down");
    expect(fetchLiveSerp).not.toHaveBeenCalled();
  });

  it("fails when the place lookup is still out after retries", async () => {
    vi.useFakeTimers();
    fetchLocations.mockRejectedValue(outage());

    const result = find();
    const settled = expect(result).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
    await vi.runAllTimersAsync();
    await settled;
    expect(fetchLiveSerp).not.toHaveBeenCalled();
  });

  it("retries the place lookup through an outage", async () => {
    vi.useFakeTimers();
    fetchLocations.mockRejectedValueOnce(outage());

    const result = find();
    await vi.runAllTimersAsync();

    expect((await result).area).toBe("Gaithersburg, Maryland");
  });

  it("puts the service into the query word for word", async () => {
    await findCandidates(
      { services: ["plumber $& {area}"], area: null },
      "saved.com",
      market,
      vi.fn(),
    );

    expect(keywords()).toEqual(["plumber $& {area}"]);
  });

  it("keeps only config item types that have a domain", async () => {
    fetchLiveSerp.mockResolvedValue(
      serp([
        item("organic.com"),
        item("local.com", "local_pack"),
        item("ad.com", "paid"),
        item("video.com", "video"),
        item(null),
      ]),
    );

    expect(domains(await find())).toEqual(["organic.com", "local.com"]);
  });

  it("finds no candidates when every search is an outage after retries", async () => {
    vi.useFakeTimers();
    fetchLiveSerp.mockRejectedValue(outage());

    const result = find();
    await vi.runAllTimersAsync();

    expect(domains(await result)).toEqual([]);
    // Each query: the first try and one retry per configured wait.
    expect(fetchLiveSerp).toHaveBeenCalledTimes(
      business.services.length *
        COMPETITOR_RESEARCH.queries.local.length *
        (COMPETITOR_RESEARCH.retryDelaysMs.length + 1),
    );
  });

  it("waits the configured time before each retry", async () => {
    vi.useFakeTimers();
    fetchLiveSerp.mockRejectedValueOnce(outage()).mockResolvedValue(serp([]));

    const result = find();
    await vi.advanceTimersByTimeAsync(
      (COMPETITOR_RESEARCH.retryDelaysMs[0] ?? 0) - 1,
    );
    const before = fetchLiveSerp.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(fetchLiveSerp.mock.calls.length).toBe(before + 1);
    await result;
  });

  it("tries the map-pack link lookup again after one timeout", async () => {
    vi.useFakeTimers();
    fetchLiveSerp.mockResolvedValue(serp([pin("a")]));
    resolveGotoUrls
      .mockRejectedValueOnce(timeout())
      .mockResolvedValue(resolved({ a: "https://mapshop.com" }));

    const result = find();
    await vi.runAllTimersAsync();

    expect(domains(await result)).toEqual(["mapshop.com"]);
    expect(resolveGotoUrls).toHaveBeenCalledTimes(2);
  });

  it("stops after the configured link lookup timeouts, and never retries a search timeout", async () => {
    vi.useFakeTimers();
    fetchLiveSerp
      .mockRejectedValueOnce(timeout())
      .mockResolvedValue(serp([pin("a")]));
    resolveGotoUrls.mockRejectedValue(timeout());

    const result = find();
    const settled = expect(result).rejects.toThrow();
    await vi.runAllTimersAsync();
    await settled;

    expect(fetchLiveSerp).toHaveBeenCalledTimes(business.services.length);
    resolveGotoUrls.mockClear();
    fetchLiveSerp.mockResolvedValue(serp([pin("a")]));
    const lookup = find();
    const failed = expect(lookup).rejects.toThrow();
    await vi.runAllTimersAsync();
    await failed;
    expect(resolveGotoUrls).toHaveBeenCalledTimes(
      COMPETITOR_RESEARCH.linkLookupTimeoutRetries + 1,
    );
  });

  it("throws when no search succeeds and one failed for a non-outage reason", async () => {
    vi.useFakeTimers();
    fetchLiveSerp
      .mockRejectedValueOnce(new AppError("DATAFORSEO_AUTH_FAILED"))
      .mockRejectedValue(outage());

    const result = find();
    const settled = expect(result).rejects.toThrow(
      "Website research was incomplete",
    );
    await vi.runAllTimersAsync();
    await settled;
  });

  it("fails the run when one search still fails after retries", async () => {
    vi.useFakeTimers();
    fetchLiveSerp
      .mockResolvedValueOnce(serp([item("rival.com")]))
      .mockRejectedValue(outage());
    const spend = vi.fn();

    const result = find(spend);
    const settled = expect(result).rejects.toThrow(
      "Website research was incomplete",
    );
    await vi.runAllTimersAsync();
    await settled;
    expect(spend.mock.calls).toEqual([[0.002]]);
  });

  it("spends what a failed search was charged, and retries it", async () => {
    vi.useFakeTimers();
    const charged = new DataforseoChargedTaskError(
      "Internal SE Server Error.",
      { path: ["v3"], costUsd: 0.002 },
      false,
      "UPSTREAM_UNAVAILABLE",
    );
    fetchLiveSerp
      .mockRejectedValueOnce(charged)
      .mockResolvedValue(serp([item("rival.com")], 0.003));
    const spend = vi.fn();

    const result = find(spend);
    await vi.runAllTimersAsync();

    expect(domains(await result)).toEqual(["rival.com"]);
    expect(spend.mock.calls).toEqual([[0.002], [0.003], [0.003]]);
  });

  it("spends each search's cost", async () => {
    const spend = vi.fn();
    fetchLiveSerp
      .mockResolvedValueOnce(serp([], 0.002))
      .mockResolvedValueOnce(serp([], 0.003));

    await find(spend);

    expect(spend.mock.calls).toEqual([[0.002], [0.003]]);
  });
});
