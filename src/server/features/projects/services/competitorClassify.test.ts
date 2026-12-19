import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateText, requireOpenRouterCostUsd } = vi.hoisted(() => ({
  generateText:
    vi.fn<
      (options: { onStepFinish: (step: object) => unknown }) => Promise<unknown>
    >(),
  requireOpenRouterCostUsd: vi.fn(),
}));
vi.mock("ai", () => ({
  generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/chatAgent", () => ({ requireOpenRouterCostUsd }));
// Loaded with the search code; never called here.
vi.mock("@/server/lib/dataforseo/serp-locations", () => ({}));

import { classifyCompetitors } from "./competitorResearch";
import { COMPETITOR_RESEARCH } from "@/shared/competitor-research";
import {
  business,
  candidate,
  model,
  stepFinished,
} from "./competitorResearchTestFixtures";

beforeEach(() => {
  requireOpenRouterCostUsd.mockResolvedValue(0.01);
});

const answer =
  (picked: { domain: string }[]) =>
  async ({ onStepFinish }: { onStepFinish: (step: object) => unknown }) => {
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
  };
const runClassify = (candidates: { domain: string }[], spend = vi.fn()) =>
  classifyCompetitors(
    candidates,
    { ...business, domain: "saved.com" },
    model,
    new AbortController().signal,
    spend,
  );
const classify = (
  candidates: { domain: string }[],
  picked: { domain: string }[],
  spend = vi.fn(),
) => {
  generateText.mockImplementation(answer(picked));
  return runClassify(candidates, spend);
};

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

  it("keeps the picks in search order, whatever order the model gives", async () => {
    const result = await classify(
      [candidate("first.com"), candidate("second.com"), candidate("third.com")],
      [candidate("third.com"), candidate("first.com")],
    );

    expect(result.map(({ domain }) => domain)).toEqual([
      "first.com",
      "third.com",
    ]);
  });

  it("caps the competitors at the config maximum", async () => {
    const many = Array.from(
      { length: COMPETITOR_RESEARCH.maxCompetitors + 2 },
      (_, n) => candidate(`rival${n}.com`),
    );

    const result = await classify(many, many);

    expect(result).toHaveLength(COMPETITOR_RESEARCH.maxCompetitors);
    expect(generateText.mock.calls[0]?.[0]).toMatchObject({
      seed: COMPETITOR_RESEARCH.seed,
    });
  });

  it("spends the pick call's cost", async () => {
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
    generateText.mockImplementation(async ({ onStepFinish }) => {
      await stepFinished(onStepFinish);
      throw new Error("invalid JSON");
    });

    await expect(runClassify([candidate("rival.com")], spend)).rejects.toThrow(
      "invalid JSON",
    );
    expect(spend).toHaveBeenCalledExactlyOnceWith(0.01);
  });
});
