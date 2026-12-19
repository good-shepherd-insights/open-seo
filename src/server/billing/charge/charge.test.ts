import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  creditsForProviderUsd,
} from "@/shared/billing";
import type { PaidAction } from "@/shared/prices";

type Pool = "monthly" | "topup";

const { billing, balances, agentWallets, isHosted } = vi.hoisted(() => {
  const pools = { monthly: 0, topup: 0, budgetSpent: false };
  const locks = new Map<string, { pool: Pool; credits: number }>();
  return {
    balances: pools,
    isHosted: vi.fn(),
    agentWallets: { getById: vi.fn(), addSpent: vi.fn() },
    // Billing's hold is atomic: a hold the balance can't cover is refused.
    billing: {
      hold: vi.fn(
        async (args: {
          id: string;
          feature: string;
          amount: number;
          properties: Record<string, unknown>;
        }) => {
          const pool: Pool =
            args.feature === "usage_credits" ? "monthly" : "topup";
          // A spent auto-reload budget refuses top-up with credits left.
          if (
            pools[pool] < args.amount ||
            (pool === "topup" && pools.budgetSpent)
          )
            return { allowed: false, remaining: pools[pool] };
          pools[pool] -= args.amount;
          locks.set(args.id, { pool, credits: args.amount });
          return { allowed: true, remaining: pools[pool] };
        },
      ),
      settle: vi.fn(
        async (
          id: string,
          amount: number,
          _properties: Record<string, unknown>,
        ) => {
          const lock = locks.get(id);
          if (!lock) return { settled: false };
          locks.delete(id);
          pools[lock.pool] += lock.credits - amount;
          return { settled: true };
        },
      ),
    },
  };
});

vi.mock("cloudflare:workers", () => ({
  waitUntil: () => {
    throw new Error("no request");
  },
}));
vi.mock("@/server/billing-management/client", () => ({ billing }));
vi.mock("@/server/features/agent-wallets/AgentWalletRepository", () => ({
  AgentWalletRepository: agentWallets,
}));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: isHosted,
}));
vi.mock("@/server/lib/posthog", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/server/email/onboarding-drip", () => ({
  sendCreditsExhaustedEvent: vi.fn(),
}));

import { sendCreditsExhaustedEvent } from "@/server/email/onboarding-drip";
import { charge, reserve, settle } from "@/server/billing/charge";
import { DataforseoChargedTaskError } from "@/server/lib/dataforseo/envelope";

const customer = {
  organizationId: "org_1",
  userId: "user_1",
  userEmail: "a@example.com",
};

// A feature's new paid action: its price entry is all it adds to the table.
const lookup: PaidAction<{ rows: number }> = {
  id: "sampleLookup",
  label: "Sample lookup",
  creditFeature: "keyword_research",
  credits: (input) => input.rows * 10,
};
const input = { rows: 3 }; // a 30-credit quote

const ok = vi.fn();

beforeEach(() => {
  balances.monthly = 1000;
  balances.topup = 0;
  balances.budgetSpent = false;
  isHosted.mockResolvedValue(true);
  agentWallets.getById.mockResolvedValue(null);
  ok.mockResolvedValue({ data: "result" });
});

describe("charge", () => {
  it("runs a new action from its price entry and one call, charging the quote", async () => {
    expect(await charge(customer, lookup, input, ok)).toBe("result");
    expect(balances.monthly).toBe(970);
  });

  it("writes the usage record on the hold and the settle", async () => {
    await charge(customer, lookup, input, ok, { detail: "example.com" });
    const record = {
      action: "sampleLookup",
      label: "Sample lookup",
      detail: "example.com",
      creditFeature: "keyword_research",
    };
    expect(billing.hold.mock.calls[0][0]).toMatchObject({
      properties: record,
    });
    expect(billing.settle.mock.calls[0][2]).toMatchObject(record);
  });

  it("settles at the provider's cost when it is under the quote", async () => {
    ok.mockResolvedValue({ data: "result", billing: { costUsd: 0.002 } });
    await charge(customer, lookup, input, ok);
    expect(balances.monthly).toBe(1000 - creditsForProviderUsd(0.002));
  });

  it("charges an actual above the quote at the quote, and logs it", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    ok.mockResolvedValue({ data: "result", billing: { costUsd: 1 } });
    await charge(customer, lookup, input, ok);
    expect(balances.monthly).toBe(970);
    expect(error).toHaveBeenCalledWith(
      "[billing] estimate undershoot",
      expect.objectContaining({ quoted: 30 }),
    );
  });

  it("releases the hold when the work fails", async () => {
    ok.mockRejectedValue(new Error("provider down"));
    await expect(charge(customer, lookup, input, ok)).rejects.toThrow(
      "provider down",
    );
    expect(balances.monthly).toBe(1000);
  });

  it("does not charge a failure the provider billed, and logs the cost", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    ok.mockRejectedValue(
      new DataforseoChargedTaskError("task failed", {
        costUsd: 0.01,
        path: ["v3", "x"],
      }),
    );
    await expect(charge(customer, lookup, input, ok)).rejects.toThrow(
      "task failed",
    );
    expect(balances.monthly).toBe(1000);
    expect(warn).toHaveBeenCalledWith(
      "[billing] provider cost absorbed",
      expect.objectContaining({ costUsd: 0.01 }),
    );
  });

  it("lets only one of two racing charges through when the balance covers one", async () => {
    balances.monthly = 30;
    const results = await Promise.allSettled([
      charge(customer, lookup, input, ok),
      charge(customer, lookup, input, ok),
    ]);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toMatchObject([{ reason: { code: "INSUFFICIENT_CREDITS" } }]);
    expect(ok).toHaveBeenCalledOnce();
    expect(balances.monthly).toBe(0);
  });

  it("splits a quote monthly first, then top-up, and settles monthly first", async () => {
    balances.monthly = 10;
    balances.topup = 100;
    ok.mockResolvedValue({ data: "result", billing: { credits: 15 } });
    await charge(customer, lookup, input, ok);
    expect(balances).toMatchObject({ monthly: 0, topup: 95 });
  });

  it("refuses with INSUFFICIENT_CREDITS, before the work, when no pool covers the quote", async () => {
    balances.monthly = 10;
    balances.topup = 10;
    await expect(charge(customer, lookup, input, ok)).rejects.toMatchObject({
      code: "INSUFFICIENT_CREDITS",
    });
    expect(ok).not.toHaveBeenCalled();
  });

  it("refuses an agent wallet's charge past its cap before the work", async () => {
    agentWallets.getById.mockResolvedValue({ spendCapUsd: 1, spentUsd: 0.98 });
    await expect(
      charge({ ...customer, agentWalletId: "wallet_1" }, lookup, input, ok),
    ).rejects.toMatchObject({ code: "PLAN_LIMIT_REACHED" });
    expect(ok).not.toHaveBeenCalled();
  });

  it("counts a held quote against the agent wallet cap until it settles", async () => {
    let spentUsd = 0;
    agentWallets.getById.mockImplementation(async () => ({
      spendCapUsd: 0.05,
      spentUsd,
    }));
    agentWallets.addSpent.mockImplementation(
      async (_id: string, usd: number) => {
        spentUsd += usd;
      },
    );
    const agent = { ...customer, agentWalletId: "wallet_1" };

    const first = await reserve(agent, lookup, input);
    await expect(reserve(agent, lookup, input)).rejects.toMatchObject({
      code: "PLAN_LIMIT_REACHED",
    });
    await settle(agent, first, { credits: 10 });
    expect(spentUsd).toBeCloseTo(0.01);
  });

  it("names a spent auto-reload budget, without the credits-exhausted email", async () => {
    balances.monthly = 0;
    balances.topup = 12_000;
    balances.budgetSpent = true;
    await expect(charge(customer, lookup, input, ok)).rejects.toThrow(/budget/);
    expect(sendCreditsExhaustedEvent).not.toHaveBeenCalled();
  });

  it("charges an x402 payer, not the organization's credits", async () => {
    const payer = { maxUsd: 1, usedUsd: 0 };
    ok.mockResolvedValue({ data: "result", billing: { costUsd: 0.002 } });
    await charge({ ...customer, payer }, lookup, input, ok);
    expect(payer.usedUsd).toBeCloseTo(creditsForProviderUsd(0.002) / 1000);
    expect(billing.hold).not.toHaveBeenCalled();
    expect(balances.monthly).toBe(1000);
  });
});

describe("reserve and settle", () => {
  it("settles a reservation kept in Workflow state at the units used", async () => {
    // Workflow step state is structured-cloned between steps.
    const reservation = structuredClone(await reserve(customer, lookup, input));
    expect(reservation.holds.map((hold) => hold.featureId)).toEqual([
      AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
    ]);
    await settle(customer, reservation, {
      credits: lookup.credits({ rows: 1 }),
    });
    expect(balances.monthly).toBe(990);
  });
});
