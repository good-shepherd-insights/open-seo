/* eslint-disable max-lines */
import { describe, expect, it, vi } from "vitest";
import {
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  creditsForProviderUsd,
} from "@/shared/billing";
import { prices } from "@/shared/prices";

interface HoldArg {
  id: string;
  organizationId: string;
  feature: string;
  amount: number;
  properties: Record<string, unknown>;
}

const {
  holdMock,
  settleMock,
  getOrCreateMock,
  isHostedServerAuthModeMock,
  mockEnv,
  agentWallets,
} = vi.hoisted(() => ({
  agentWallets: { getById: vi.fn(), addSpent: vi.fn() },
  holdMock:
    vi.fn<(arg: HoldArg) => Promise<{ allowed: boolean; remaining: number }>>(),
  settleMock:
    vi.fn<
      (
        id: string,
        amount: number,
        properties: object,
      ) => Promise<{ settled: boolean }>
    >(),
  getOrCreateMock: vi.fn(),
  isHostedServerAuthModeMock: vi.fn(),
  mockEnv: {},
}));

vi.mock("cloudflare:workers", () => ({
  env: mockEnv,
  waitUntil: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({
  billing: { hold: holdMock, settle: settleMock },
}));

// Keep the real subscription module (reserve/settle run against the mocked
// billing client) and only stub the customer lookup, so the hold logic stays
// exercised end to end through the client.
vi.mock("@/server/billing/subscription", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    getOrCreateOrganizationCustomer: getOrCreateMock,
  };
});

vi.mock("@/server/features/agent-wallets/AgentWalletRepository", () => ({
  AgentWalletRepository: agentWallets,
}));

vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: isHostedServerAuthModeMock,
}));

vi.mock("@/server/lib/posthog", () => ({
  captureServerEvent: vi.fn(),
}));

vi.mock("@/server/email/onboarding-drip", () => ({
  sendCreditsExhaustedEvent: vi.fn(),
}));

// Mock every section module the client wraps so meterDataforseoCall's
// `execute()` resolves to a controllable fixture.
vi.mock("@/server/lib/dataforseo/labs", () => ({
  fetchRelatedKeywords: vi.fn(),
  fetchKeywordSuggestions: vi.fn(),
  fetchKeywordIdeas: vi.fn(),
  fetchDomainRankOverview: vi.fn(),
  fetchRankedKeywords: vi.fn(),
  fetchRelevantPages: vi.fn(),
  fetchKeywordOverview: vi.fn(),
  fetchSerpCompetitors: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/serp", () => ({
  postSerpTask: vi.fn(),
  postRankCheckTasks: vi.fn(),
  fetchLocalSerp: vi.fn(),
  postLocalSerpTasks: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/business", () => ({
  fetchBusinessListingsSearch: vi.fn(),
  fetchQuestionsAnswers: vi.fn(),
  fetchMyBusinessInfo: vi.fn(),
  postGoogleReviewsTask: vi.fn(),
  postMyBusinessUpdatesTask: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/google-ads", () => ({
  fetchAdsKeywordIdeas: vi.fn(),
  fetchAdsSearchVolume: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/backlinks", () => ({
  fetchBacklinksSummary: vi.fn(),
  fetchBacklinksRows: vi.fn(),
  fetchReferringDomains: vi.fn(),
  fetchDomainPagesSummary: vi.fn(),
  fetchBacklinksHistory: vi.fn(),
}));
vi.mock("@/server/features/history/backlinkHistory", () => ({
  keepBacklinks: vi.fn(),
  keepReferringDomains: vi.fn(),
  keepBacklinkPages: vi.fn(),
  keepBacklinkHistory: vi.fn(),
}));
vi.mock("@/server/lib/dataforseo/ai", () => ({
  fetchLlmMentionsSearch: vi.fn(),
  fetchLlmAggregatedMetrics: vi.fn(),
  fetchLlmTopPages: vi.fn(),
  fetchLlmCrossAggregatedMetrics: vi.fn(),
  fetchLlmResponse: vi.fn(),
}));

vi.mock("@/server/lib/dataforseo/ai-tracking", () => ({
  fetchAiTrackingLiveAnswer: vi.fn(),
}));

import { waitUntil } from "cloudflare:workers";
import { createDataforseoClient } from "@/server/lib/dataforseo/client";
import { withDataforseoSlots } from "@/server/lib/dataforseo/request-slots";
import { AppError } from "@/server/lib/errors";
import {
  fetchBacklinksRows,
  fetchBacklinksSummary,
} from "@/server/lib/dataforseo/backlinks";
import { keepBacklinks } from "@/server/features/history/backlinkHistory";
import { postSerpTask } from "@/server/lib/dataforseo/serp";
import { fetchAiTrackingLiveAnswer } from "@/server/lib/dataforseo/ai-tracking";

const billingCustomer = {
  organizationId: "org_123",
  userId: "user_123",
  userEmail: "alice@example.com",
};

const backlinksInput = {
  target: "example.com",
};
const backlinksPath = ["v3", "backlinks", "summary", "live"];

// Below the summary estimate, as a real charge is (the estimate is an upper bound).
const RAW_COST = 0.02;
const EXPECTED_CREDITS = creditsForProviderUsd(RAW_COST);
const ESTIMATED_CREDITS = prices.backlinksSummary.credits(backlinksInput);

function setupHostedMode() {
  isHostedServerAuthModeMock.mockResolvedValue(true);
  getOrCreateMock.mockResolvedValue({ id: "org_123" });
  settleMock.mockResolvedValue({ settled: true });
}

// Monthly balance only; topup reads empty.
function mockMonthlyBalance(monthly: number) {
  holdMock.mockImplementation(async (args) => {
    const remaining =
      args.feature === AUTUMN_SEO_DATA_BALANCE_FEATURE_ID ? monthly : 0;
    return { allowed: remaining >= args.amount, remaining };
  });
}

function mockDataforseoResult(costUsd: number) {
  vi.mocked(fetchBacklinksSummary).mockResolvedValue({
    data: { rank: 42 },
    billing: { costUsd, path: backlinksPath },
  });
}

describe("metered client", () => {
  it("skips billing in non-hosted mode", async () => {
    isHostedServerAuthModeMock.mockResolvedValue(false);
    mockDataforseoResult(RAW_COST);

    const client = createDataforseoClient(billingCustomer);
    const result = await client.backlinks.summary(backlinksInput);

    expect(result).toEqual({ rank: 42 });
    expect(holdMock).not.toHaveBeenCalled();
    expect(settleMock).not.toHaveBeenCalled();
  });

  it("returns a paid result even when keeping its history fails", async () => {
    isHostedServerAuthModeMock.mockResolvedValue(false);
    vi.mocked(fetchBacklinksRows).mockResolvedValue({
      data: { items: [], totalCount: 0 },
      billing: { costUsd: RAW_COST, path: backlinksPath },
    });
    vi.mocked(keepBacklinks).mockRejectedValue(new Error("D1 down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const client = createDataforseoClient({
      ...billingCustomer,
      projectId: "proj_1",
    });
    const result = await client.backlinks.rows(backlinksInput);

    expect(result).toEqual({ items: [], totalCount: 0 });
    expect(keepBacklinks).toHaveBeenCalled();
  });

  it("holds the estimate, then confirms the hold at the billed cost", async () => {
    setupHostedMode();
    mockMonthlyBalance(5000);
    mockDataforseoResult(RAW_COST);

    const client = createDataforseoClient(billingCustomer);
    const result = await client.backlinks.summary(backlinksInput);

    expect(result).toEqual({ rank: 42 });
    expect(holdMock).toHaveBeenCalledTimes(1);
    const [holdCall] = holdMock.mock.calls[0];
    expect(holdCall).toMatchObject({
      organizationId: "org_123",
      feature: AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
      amount: ESTIMATED_CREDITS,
      // The hold and the settle are separate usage events, so the billing
      // page's feature breakdown needs the feature on the hold too.
      properties: { creditFeature: "backlinks" },
    });
    expect(settleMock).toHaveBeenCalledTimes(1);
    expect(settleMock.mock.calls[0].slice(0, 2)).toEqual([
      holdCall.id,
      EXPECTED_CREDITS,
    ]);
  });

  it("in a request, returns before the settle and settles one hold at a time after it", async () => {
    setupHostedMode();
    mockMonthlyBalance(5000);
    mockDataforseoResult(RAW_COST);
    const finishSettle: Array<() => void> = [];
    settleMock.mockImplementation(
      () =>
        new Promise((resolve) =>
          finishSettle.push(() => resolve({ settled: true })),
        ),
    );

    const client = createDataforseoClient(billingCustomer);
    const results = await withDataforseoSlots(() =>
      Promise.all([
        client.backlinks.summary(backlinksInput),
        client.backlinks.summary(backlinksInput),
      ]),
    );

    expect(results).toEqual([{ rank: 42 }, { rank: 42 }]);
    // Registered with the request, so a client disconnect can't skip them.
    expect(vi.mocked(waitUntil)).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(settleMock).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve));
    expect(settleMock).toHaveBeenCalledTimes(1);
    finishSettle[0]();
    await vi.waitFor(() => expect(settleMock).toHaveBeenCalledTimes(2));
    finishSettle[1]();
    await Promise.all(vi.mocked(waitUntil).mock.calls.map(([work]) => work));
  });

  it("outside a request (Workflows), waits for the settle before returning", async () => {
    setupHostedMode();
    mockMonthlyBalance(5000);
    mockDataforseoResult(RAW_COST);
    const finishSettle: Array<() => void> = [];
    settleMock.mockReturnValue(
      new Promise((resolve) =>
        finishSettle.push(() => resolve({ settled: true })),
      ),
    );

    let returned = false;
    const call = createDataforseoClient(billingCustomer)
      .backlinks.summary(backlinksInput)
      .then(() => (returned = true));
    await vi.waitFor(() => expect(settleMock).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve));
    expect(returned).toBe(false);
    finishSettle[0]();
    await call;
  });
});

describe("taskPostBatch", () => {
  const input = {
    keyword: "running shoes",
    locationCode: 2840,
    languageCode: "en",
    device: "desktop" as const,
    depth: 10,
  };
  const callEstimate = prices.serpSearch.credits(input);
  const billed = {
    data: "task-1",
    billing: {
      costUsd: 0.001,
      path: ["v3", "serp", "google", "organic", "task_post"],
    },
  };

  it("holds the batch's summed price once and settles once on the calls that succeeded", async () => {
    setupHostedMode();
    mockMonthlyBalance(5000);
    vi.mocked(postSerpTask)
      .mockResolvedValueOnce(billed)
      .mockRejectedValueOnce(
        new AppError("UPSTREAM_UNAVAILABLE", "DataForSEO timed out"),
      )
      .mockResolvedValueOnce(billed);

    const client = createDataforseoClient(billingCustomer);
    const settled = await client.serp.taskPostBatch([input, input, input]);

    expect(settled.map((outcome) => outcome.status)).toEqual([
      "fulfilled",
      "rejected",
      "fulfilled",
    ]);
    expect(holdMock).toHaveBeenCalledTimes(1);
    expect(holdMock.mock.calls[0][0]).toMatchObject({
      amount: 3 * callEstimate,
    });
    expect(settleMock).toHaveBeenCalledTimes(1);
    expect(settleMock.mock.calls[0][1]).toBe(creditsForProviderUsd(0.002));
  });

  it("refuses the whole batch, posting nothing, when no pool covers it", async () => {
    setupHostedMode();
    mockMonthlyBalance(2 * callEstimate);

    const client = createDataforseoClient(billingCustomer);
    await expect(
      client.serp.taskPostBatch([input, input, input]),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_CREDITS" });
    expect(postSerpTask).not.toHaveBeenCalled();
  });
});

describe("trackingLiveBatch", () => {
  it("charges live answers the one AI answer price, for the answers that arrived", async () => {
    setupHostedMode();
    mockMonthlyBalance(5000);
    vi.mocked(fetchAiTrackingLiveAnswer)
      .mockResolvedValueOnce({
        data: {
          status: "failed",
          message: "x",
          code: "INTERNAL_ERROR",
          retryable: false,
        },
        billing: { costUsd: 0.004, path: ["live"] },
      })
      .mockRejectedValueOnce(new AppError("UPSTREAM_UNAVAILABLE"));
    const input = {
      engine: "chatgpt" as const,
      task: { tag: "a", prompt: "p" },
      locationCode: 2840,
      languageCode: "en",
    };

    await createDataforseoClient(billingCustomer).aiSearch.trackingLiveBatch([
      input,
      input,
    ]);

    expect(holdMock.mock.calls[0][0]).toMatchObject({
      amount: prices.aiAnswers.credits([input, input]),
    });
    expect(settleMock.mock.calls[0][1]).toBe(prices.aiAnswers.credits([input]));
  });
});
