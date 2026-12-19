import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Ai from "ai";
import { z } from "zod";

const {
  generateText,
  readSite,
  search,
  listSections,
  listCompetitors,
  listKeywords,
  spend,
} = vi.hoisted(() => ({
  generateText:
    vi.fn<
      (options: {
        output: { schema: unknown };
        prompt: string;
        abortSignal: AbortSignal;
        onStepFinish?: (step: { providerMetadata: object }) => Promise<void>;
      }) => Promise<{ output: Record<string, unknown> }>
    >(),
  readSite: vi.fn(),
  search: vi.fn<(input: { keyword: string }) => Promise<unknown>>(),
  listSections: vi.fn(),
  listCompetitors: vi.fn(),
  listKeywords: vi.fn(),
  spend: vi.fn(),
}));
vi.mock("ai", async (importOriginal) => ({
  NoObjectGeneratedError: (await importOriginal<typeof Ai>())
    .NoObjectGeneratedError,
  generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/scrape", () => ({ readSite }));
vi.mock("@/server/lib/dataforseo/serp", () => ({ fetchLiveSerp: search }));
vi.mock("@/server/lib/dataforseo/serp-locations", () => ({
  fetchSerpLocationsForCountry: async () => [
    { locationName: "Gaithersburg,Maryland,United States" },
  ],
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getRequiredEnvValue: vi.fn(),
  getOptionalEnvValue: vi.fn(),
}));
vi.mock("@/server/lib/openrouter", () => ({
  buildChatAgentModel: vi.fn(),
  requireOpenRouterAccess: vi.fn(async () => ({ apiKey: "test-key" })),
}));
vi.mock("@/server/lib/chatAgent", () => ({
  requireOpenRouterCostUsd: vi.fn(async () => 0.01),
}));
const { chargeResearch } = vi.hoisted(() => ({
  chargeResearch: vi.fn((_c, _a, _o, work: (spend: unknown) => unknown) =>
    work(spend),
  ),
}));
vi.mock("@/server/billing/researchSpend", () => ({ chargeResearch }));
vi.mock(
  "@/server/features/project-context/repositories/ProjectContextRepository",
  () => ({ ProjectContextRepository: { listSections, listCompetitors } }),
);
vi.mock(
  "@/server/features/ai-visibility/repositories/AiVisibilityRepository",
  () => ({ AiVisibilityRepository: { listResearchKeywords: listKeywords } }),
);

import { NoObjectGeneratedError } from "ai";
import { researchWebsite } from "./websiteResearch";
import { AppError } from "@/server/lib/errors";
import { customer } from "@/server/features/ai-visibility/services/aiVisibilityTestFixtures";
import { COMPETITOR_RESEARCH } from "@/shared/competitor-research";
import { prices } from "@/shared/prices";

const project = {
  id: "project",
  name: "Saved project",
  brandName: "Saved brand",
  domain: "saved.com",
  locationCode: 2840,
  languageCode: "en",
};
const topics = [
  "rank tracker",
  "seo tool",
  "backlink checker",
  "keyword research",
  "site audit",
].map((name) => ({
  name,
  prompts: [1, 2, 3, 4, 5].map((n) => `${name} question ${n}?`),
}));
const competitor = {
  name: "Researched rival",
  domain: "rival.com",
  notes: "Competing product",
};
const competitorSearch = {
  service: "rank tracker",
  area: "Gaithersburg Maryland",
};
const overview = "Saved overview".padEnd(3800, ".");
const savedKeys = ["business_overview", "positioning", "writing_preferences"];
const searches = COMPETITOR_RESEARCH.queries.local.length;
// The classify call's schema asks for competitors only.
const isClassify = (schema: unknown) =>
  schema instanceof z.ZodObject &&
  Object.keys(schema.shape).join() === "competitors";

beforeEach(() => {
  listSections.mockResolvedValue(
    savedKeys.map((key) => ({ key, content: overview })),
  );
  listCompetitors.mockResolvedValue([
    { domain: "saved-rival.com", name: "Saved rival", notes: "User notes" },
  ]);
  listKeywords.mockResolvedValue(["saved keyword"]);
  readSite.mockResolvedValue({ pages: [{ url: "https://saved.com/" }] });
  search.mockResolvedValue({
    billing: { costUsd: 0.002 },
    data: [{ type: "organic", domain: competitor.domain }],
  });
  generateText.mockImplementation(async ({ output, onStepFinish }) => {
    await onStepFinish?.({ providerMetadata: {} });
    return isClassify(output.schema)
      ? { output: { competitors: [competitor] } }
      : // Even if the model proposes replacements, only missing fields may survive.
        {
          output: {
            name: "Researched brand",
            domain: "saved.com",
            overview: "Researched overview",
            competitorSearch,
            suggestedTopics: topics,
            suggestedKeywords: ["site audit"],
          },
        };
  });
});

const invalidJson = new NoObjectGeneratedError({
  response: { id: "", timestamp: new Date(), modelId: "" },
  usage: {
    inputTokens: 0,
    inputTokenDetails: {
      noCacheTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    outputTokens: 0,
    outputTokenDetails: { textTokens: 0, reasoningTokens: 0 },
    totalTokens: 0,
  },
  finishReason: "stop",
});

describe("researchWebsite", () => {
  it("bills each search and the classify call to the one research charge", async () => {
    listCompetitors.mockResolvedValue([]);

    await researchWebsite("https://saved.com", project, customer);

    expect(chargeResearch).toHaveBeenCalledExactlyOnceWith(
      customer,
      prices.competitorResearch,
      { detail: "saved.com" },
      expect.any(Function),
    );
    expect(spend.mock.calls).toEqual([
      [0.01],
      ...Array.from({ length: searches }, (): number[] => [0.002]),
      [0.01],
    ]);
  });

  it("tells the classify call the checked place, not the drafted one", async () => {
    listCompetitors.mockResolvedValue([]);

    await researchWebsite("https://saved.com", project, customer);

    const classify = generateText.mock.calls.find(([options]) =>
      isClassify(options.output.schema),
    );
    expect(JSON.parse(classify?.[0].prompt ?? "").business.area).toBe(
      "Gaithersburg, Maryland",
    );
  });

  it("holds the plain research price when competitors are saved", async () => {
    listKeywords.mockResolvedValue([]);

    await researchWebsite("https://saved.com", project, customer);

    expect(chargeResearch.mock.calls[0]?.[1]).toBe(prices.research);
  });

  it("refuses a project country it doesn't know before any paid call", async () => {
    listCompetitors.mockResolvedValue([]);

    await expect(
      researchWebsite(
        "https://saved.com",
        { ...project, locationCode: 1 },
        customer,
      ),
    ).rejects.toThrow("Choose your project's country");
    expect(chargeResearch).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it("spends nothing through chargeResearch on free setup", async () => {
    listCompetitors.mockResolvedValue([]);

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
      { billed: false },
    );

    expect(result.competitors).toEqual([competitor]);
    expect(chargeResearch).not.toHaveBeenCalled();
    expect(spend).not.toHaveBeenCalled();
  });

  it("does no research when all project fields are already saved", async () => {
    expect(
      await researchWebsite("https://saved.com", project, customer),
    ).toMatchObject({
      name: project.brandName,
      domain: project.domain,
      overview,
      preserveCompetitors: true,
      suggestedTopics: [],
    });
    expect(generateText).not.toHaveBeenCalled();
    expect(readSite).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });

  it.each(["overview", "competitors", "keywords"] as const)(
    "researches only missing %s and preserves the other fields",
    async (field) => {
      if (field === "overview") listSections.mockResolvedValue([]);
      if (field === "competitors") listCompetitors.mockResolvedValue([]);
      if (field === "keywords") listKeywords.mockResolvedValue([]);

      const result = await researchWebsite(
        "https://saved.com",
        project,
        customer,
      );

      expect(result).toEqual({
        name: project.brandName,
        domain: project.domain,
        overview: field === "overview" ? "Researched overview" : overview,
        preserveCompetitors: field !== "competitors",
        competitors: field === "competitors" ? [competitor] : [],
        suggestedTopics: field === "keywords" ? topics : [],
        suggestedKeywords: field === "keywords" ? ["site audit"] : [],
      });
      const schema = generateText.mock.calls[0]?.[0].output.schema;
      if (!(schema instanceof z.ZodObject))
        throw new Error("Expected a schema");
      // Competitors are researched only when none are saved, from the
      // drafting call's service and area.
      expect("competitorSearch" in schema.shape).toBe(field === "competitors");
      if (field === "competitors")
        expect(search.mock.calls.map(([input]) => input.keyword)).toEqual([
          "rank tracker Gaithersburg, Maryland",
          "best rank tracker near Gaithersburg, Maryland",
        ]);
      else expect(search).not.toHaveBeenCalled();
      expect(generateText).toHaveBeenCalledTimes(
        field === "competitors" ? 2 : 1,
      );
      if (field === "keywords") expect(readSite).not.toHaveBeenCalled();
    },
  );

  it("suggests a brand name when none is saved", async () => {
    listKeywords.mockResolvedValue([]);
    const result = await researchWebsite(
      "https://saved.com",
      { ...project, brandName: null },
      customer,
    );
    expect(result.name).toBe("Researched brand");
  });

  it("drops malformed suggested keywords instead of failing the paid run", async () => {
    listKeywords.mockResolvedValue([]);
    const valid = Array.from({ length: 16 }, (_, n) => `keyword ${n}`);
    generateText.mockResolvedValueOnce({
      output: {
        suggestedTopics: topics,
        suggestedKeywords: ["far too long a keyword for research", ...valid],
      },
    });

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
    );

    expect(result.suggestedKeywords).toEqual(valid.slice(0, 15));
  });

  // Anthropic rejects the word-limit regex, so the model gets none and a long
  // name is cut instead of failing a run that is already billed.
  it("asks the model for no regex and cuts topic names to five words", async () => {
    listSections.mockResolvedValue([]);
    listCompetitors.mockResolvedValue([]);
    listKeywords.mockResolvedValue([]);
    const research = generateText.getMockImplementation();
    if (!research) throw new Error("Expected the default research mock");
    generateText.mockImplementationOnce(async (options) => {
      const { output } = await research(options);
      const longName = "best rank tracker for small agencies";
      return {
        output: {
          ...output,
          suggestedTopics: [
            { ...topics[0], name: longName },
            ...topics.slice(1),
          ],
        },
      };
    });

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
    );

    const schema = generateText.mock.calls[0]?.[0].output.schema;
    if (!(schema instanceof z.ZodType)) throw new Error("Expected a schema");
    expect(JSON.stringify(z.toJSONSchema(schema))).not.toContain('"pattern"');
    expect(result.suggestedTopics[0].name).toBe("best rank tracker for small");
  });

  it("writes prompts for saved topics instead of generating keywords", async () => {
    const names = topics.map((topic) => topic.name);
    listKeywords.mockResolvedValue(names);
    const renamed = topics.map((topic) => ({
      ...topic,
      name: `best ${topic.name}`,
    }));
    generateText.mockResolvedValueOnce({
      output: { suggestedTopics: renamed.slice(0, 3) },
    });

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
      { promptSavedTopics: true },
    );

    const schema = generateText.mock.calls[0]?.[0].output.schema;
    if (!(schema instanceof z.ZodObject)) throw new Error("Expected a schema");
    expect(Object.keys(schema.shape)).toEqual(["suggestedTopics"]);
    // The first three seed tracking, under their saved names.
    expect(result.suggestedTopics.map((topic) => topic.name)).toEqual(
      names.slice(0, 3),
    );
    expect(result.suggestedKeywords).toEqual([]);
  });

  it("drops topics that repeat a name or prompt instead of failing the paid run", async () => {
    listKeywords.mockResolvedValue([]);
    const [first, second, third, fourth] = topics;
    generateText.mockResolvedValueOnce({
      output: {
        suggestedTopics: [
          first,
          { ...second, name: " Rank  Tracker " },
          { ...third, prompts: [...third.prompts.slice(1), first.prompts[0]] },
          {
            ...fourth,
            prompts: [
              ...fourth.prompts.slice(0, 4),
              fourth.prompts[0].toUpperCase(),
            ],
          },
          topics[4],
        ],
        suggestedKeywords: [],
      },
    });

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
    );

    expect(result.suggestedTopics).toEqual([first, topics[4]]);
  });

  it.each([
    { outage: "once", competitors: [competitor], calls: searches + 1 },
    { outage: "always", competitors: [], calls: searches * 4 },
  ])(
    "leaves competitors $competitors.length without failing when search is down $outage",
    async ({ outage, competitors, calls }) => {
      vi.useFakeTimers();
      listCompetitors.mockResolvedValue([]);
      if (outage === "once")
        search.mockRejectedValueOnce(new AppError("UPSTREAM_UNAVAILABLE"));
      else search.mockRejectedValue(new AppError("UPSTREAM_UNAVAILABLE"));

      const research = researchWebsite("https://saved.com", project, customer);
      await vi.runAllTimersAsync();
      const result = await research;
      vi.useRealTimers();

      expect(search).toHaveBeenCalledTimes(calls);
      expect(result.competitors).toEqual(competitors);
    },
  );

  it("retries the drafting call when the model returns invalid JSON", async () => {
    listCompetitors.mockResolvedValue([]);
    generateText.mockRejectedValueOnce(invalidJson);

    const result = await researchWebsite(
      "https://saved.com",
      project,
      customer,
    );

    expect(generateText).toHaveBeenCalledTimes(3);
    expect(search).toHaveBeenCalledTimes(searches);
    expect(result.competitors).toEqual([competitor]);
  });

  it("explains a research deadline timeout", async () => {
    listCompetitors.mockResolvedValue([]);
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(
      AbortSignal.abort(new DOMException("", "TimeoutError")),
    );
    generateText.mockImplementation(
      ({ abortSignal }: { abortSignal: AbortSignal }) =>
        Promise.reject(abortSignal.reason),
    );

    await expect(
      researchWebsite("https://saved.com", project, customer),
    ).rejects.toThrow("Website research took too long");
    expect(generateText).toHaveBeenCalledOnce();
  });

  it("fails instead of skipping competitors when search fails for a non-outage reason", async () => {
    listCompetitors.mockResolvedValue([]);
    search.mockRejectedValue(new AppError("DATAFORSEO_AUTH_FAILED"));

    await expect(
      researchWebsite("https://saved.com", project, customer),
    ).rejects.toThrow("Website research was incomplete");
    // Not an outage, so never retried.
    expect(search).toHaveBeenCalledTimes(searches);
  });
});
