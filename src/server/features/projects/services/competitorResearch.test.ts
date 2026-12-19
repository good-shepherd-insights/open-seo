import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LanguageModel } from "ai";

const {
  fetchLiveSerp,
  fetchLocations,
  generateText,
  requireOpenRouterCostUsd,
} = vi.hoisted(() => ({
  fetchLiveSerp: vi.fn<(input: { keyword: string }) => Promise<unknown>>(),
  fetchLocations: vi.fn<(country: string) => Promise<unknown>>(),
  generateText:
    vi.fn<
      (options: { onStepFinish: (step: object) => unknown }) => Promise<unknown>
    >(),
  requireOpenRouterCostUsd: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/serp", () => ({ fetchLiveSerp }));
vi.mock("@/server/lib/dataforseo/serp-locations", () => ({
  fetchSerpLocationsForCountry: fetchLocations,
}));
vi.mock("ai", () => ({
  generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/chatAgent", () => ({ requireOpenRouterCostUsd }));

import { classifyCompetitors, findCandidates } from "./competitorResearch";
import { AppError } from "@/server/lib/errors";
import { COMPETITOR_RESEARCH } from "@/shared/competitor-research";

const market = { locationCode: 2840, languageCode: "en" };
const business = { service: "plumber", area: "Gaithersburg Maryland" };
const item = (domain: string | null, type = "organic") => ({
  type,
  domain,
  title: `${domain} title`,
  description: `${domain} description`,
});
const serp = (data: unknown[], costUsd = 0.002) => ({
  data,
  billing: { costUsd },
});
const find = (spend = vi.fn(), area: string | null = business.area) =>
  findCandidates({ ...business, area }, "saved.com", market, spend);
const keywords = () => fetchLiveSerp.mock.calls.map(([input]) => input.keyword);
const domains = (found: { candidates: { domain: string }[] }) =>
  found.candidates.map(({ domain }) => domain);
const outage = () => new AppError("UPSTREAM_UNAVAILABLE");

const model: LanguageModel = "test-model";
// Like the AI SDK, which drops errors thrown in onStepFinish.
const stepFinished = async (onStepFinish: (step: object) => unknown) => {
  try {
    await onStepFinish({ providerMetadata: {} });
  } catch {}
};
const classify = (
  candidates: { domain: string }[],
  picked: { domain: string }[],
  spend = vi.fn(),
) => {
  generateText.mockImplementationOnce(async ({ onStepFinish }) => {
    await stepFinished(onStepFinish);
    return {
      output: {
        competitors: picked.map(({ domain }) => ({
          name: `${domain} name`,
          domain,
          notes: "Sells plumbing",
        })),
      },
    };
  });
  return classifyCompetitors(
    candidates,
    { ...business, domain: "saved.com" },
    model,
    new AbortController().signal,
    spend,
  );
};
const candidate = (domain: string) => ({ domain });

beforeEach(() => {
  fetchLiveSerp.mockResolvedValue(serp([]));
  fetchLocations.mockResolvedValue([
    { locationName: "Gaithersburg,Maryland,United States" },
  ]);
  requireOpenRouterCostUsd.mockResolvedValue(0.01);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("findCandidates", () => {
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

  it("searches the local templates filled with service and the provider's place", async () => {
    expect((await find()).area).toBe("Gaithersburg, Maryland");

    expect(fetchLocations).toHaveBeenCalledExactlyOnceWith("us");
    expect(fetchLiveSerp.mock.calls.map(([input]) => input)).toEqual(
      COMPETITOR_RESEARCH.queries.local.map((query) => ({
        keyword: query
          .replace("{service}", business.service)
          .replace("{area}", "Gaithersburg, Maryland"),
        ...market,
        depth: COMPETITOR_RESEARCH.resultsPerSearch,
      })),
    );
    expect(keywords()).toEqual([
      "plumber Gaithersburg, Maryland",
      "best plumber near Gaithersburg, Maryland",
    ]);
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
        COMPETITOR_RESEARCH.queries.national.map((query) =>
          query.replace("{service}", business.service),
        ),
      );
      // A local template with no area would search "best plumber near ".
      expect(keywords()).toEqual(["plumber", "best plumber"]);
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
      { service: "plumber $& {area}", area: null },
      "saved.com",
      market,
      vi.fn(),
    );

    expect(keywords()).toEqual(["plumber $& {area}", "best plumber $& {area}"]);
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
    // Each query: the first try and three retries.
    expect(fetchLiveSerp).toHaveBeenCalledTimes(
      COMPETITOR_RESEARCH.queries.local.length * 4,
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

  it("returns the candidates of the searches that succeeded", async () => {
    vi.useFakeTimers();
    fetchLiveSerp
      .mockResolvedValueOnce(serp([item("rival.com")]))
      .mockRejectedValue(outage());

    const result = find();
    await vi.runAllTimersAsync();

    expect(domains(await result)).toEqual(["rival.com"]);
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

describe("classifyCompetitors", () => {
  it("keeps only domains from the results, once each", async () => {
    const result = await classify(
      [candidate("rival.com"), candidate("other.com")],
      [
        candidate("rival.com"),
        candidate("invented.com"),
        candidate("rival.com"),
        candidate("other.com"),
      ],
    );

    expect(result.map(({ domain }) => domain)).toEqual([
      "rival.com",
      "other.com",
    ]);
  });

  it("caps the competitors at the config maximum", async () => {
    const many = Array.from(
      { length: COMPETITOR_RESEARCH.maxCompetitors + 2 },
      (_, n) => candidate(`rival${n}.com`),
    );

    const result = await classify(many, many);

    expect(result).toHaveLength(COMPETITOR_RESEARCH.maxCompetitors);
  });

  it("spends the classify call's cost", async () => {
    const spend = vi.fn();

    await classify([candidate("rival.com")], [], spend);

    expect(spend).toHaveBeenCalledExactlyOnceWith(0.01);
  });

  it("fails when the model reports no cost", async () => {
    requireOpenRouterCostUsd.mockRejectedValueOnce(new Error("no cost"));

    await expect(classify([candidate("rival.com")], [])).rejects.toThrow(
      "no cost",
    );
  });

  it("spends an attempt whose output was invalid", async () => {
    const spend = vi.fn();
    generateText.mockImplementationOnce(async ({ onStepFinish }) => {
      await stepFinished(onStepFinish);
      throw new Error("invalid JSON");
    });

    await expect(
      classifyCompetitors(
        [candidate("rival.com")],
        { ...business, domain: "saved.com" },
        model,
        new AbortController().signal,
        spend,
      ),
    ).rejects.toThrow("invalid JSON");
    expect(spend).toHaveBeenCalledExactlyOnceWith(0.01);
  });
});
