import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTUMN_PAID_PLAN_FEATURE_ID,
  AUTUMN_PLAN_TOP_UP_PLAN_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";
import type { BillingAccount } from "@/server/billing-management/schema";
import { balance, billingAccount } from "@/server/billing-management/testing";

const { billing, sendLoopsEventMock, contactsMock } = vi.hoisted(() => ({
  billing: {
    account: vi.fn(),
    purchase: vi.fn<
      (
        userId: string,
        body: {
          id: string;
          plan: string;
          quantities: Record<string, number>;
        },
      ) => Promise<unknown>
    >(),
    setAutoTopUp: vi.fn(),
    autoTopUpOff: vi.fn(),
  },
  sendLoopsEventMock: vi.fn(),
  contactsMock: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({ billing }));
vi.mock("@/server/lib/posthog", () => ({ captureServerEvent: vi.fn() }));
// No request context here, so runAfterResponse awaits the capture.
vi.mock("cloudflare:workers", () => ({
  waitUntil: () => {
    throw new Error("waitUntil() called outside a request context");
  },
}));
vi.mock("@/server/billing/loops-sync", () => ({
  getOrganizationContacts: contactsMock,
}));
vi.mock("@/server/email/loops-client", () => ({
  sendLoopsEvent: sendLoopsEventMock,
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: vi.fn().mockResolvedValue("loops-key"),
}));

import {
  disableAutoReloadIfUnpaid,
  handleAutoReloadEvent,
  setOrganizationAutoReload,
} from "./auto-reload";

const owner = { organizationId: "org_1", role: "owner", userId: "user_1" };
const settings = { amountUsd: 20, monthlyLimitUsd: 100 };
const feature = AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID;

/** Saved before: $30 reloads within a $120 budget. */
const saved = (
  enabled: boolean,
  extra: Partial<BillingAccount["autoTopUps"][string]> = {},
) => ({
  [feature]: {
    enabled,
    threshold: 5000,
    quantity: 30000,
    maxPurchasesPerMonth: 9,
    budget: { limit: 120000, used: 0 },
    failure: null,
    ...extra,
  },
});

/** A paying customer with a card who bought a top-up before. */
const customer = (over: Partial<BillingAccount> = {}) =>
  billingAccount({
    flags: { [AUTUMN_PAID_PLAN_FEATURE_ID]: { plan: "base-plan" } },
    hasPaymentMethod: true,
    purchases: [AUTUMN_PLAN_TOP_UP_PLAN_ID],
    balances: { [feature]: balance(9000) },
    ...over,
  });

beforeEach(() => {
  for (const mock of Object.values(billing)) mock.mockReset();
  billing.account.mockResolvedValue(customer());
  billing.purchase.mockResolvedValue({ state: "charged" });
  contactsMock.mockResolvedValue([
    { userId: "user_1", email: "owner@example.com", role: "owner" },
    { userId: "user_2", email: "member@example.com", role: "member" },
  ]);
  sendLoopsEventMock.mockReset();
  sendLoopsEventMock.mockResolvedValue({ duplicate: false });
});

describe("setOrganizationAutoReload", () => {
  it("turns auto-reload on with the fixed threshold, its backstop and the budget", async () => {
    await setOrganizationAutoReload(owner, { enabled: true, ...settings });

    // Credits above the threshold and a purchase to price from: billing can
    // take it from here without a charge now.
    expect(billing.purchase).not.toHaveBeenCalled();
    expect(billing.setAutoTopUp).toHaveBeenCalledWith(owner, {
      feature,
      enabled: true,
      threshold: 5000,
      quantity: 20000,
      maxPurchasesPerMonth: 11,
      budget: 100000,
    });
  });

  it.each([
    [
      "the balance is at the threshold",
      { balances: { [feature]: balance(5000) } },
    ],
    ["the organization never bought a top-up", { purchases: [] }],
    [
      "the last reload failed and the balance is still low",
      {
        balances: { [feature]: balance(0) },
        autoTopUps: saved(true, {
          failure: { reason: "charge_failed", at: 1 },
        }),
      },
    ],
  ])(
    "buys the first reload with the saved card before turning on when %s",
    async (_, over) => {
      billing.account.mockResolvedValue(customer(over));

      await setOrganizationAutoReload(owner, { enabled: true, ...settings });

      const [caller, body] = billing.purchase.mock.calls[0] ?? [];
      expect(caller).toBe(owner);
      expect(body).toMatchObject({
        plan: AUTUMN_PLAN_TOP_UP_PLAN_ID,
        quantities: { [feature]: 20000 },
      });
      // Keyed, so a double click or retry within the hour charges once.
      expect(body?.id).toMatch(/^reload_[0-9a-f]{64}$/);
      // The purchase lands before the control, so billing's own enable-time
      // purchase sees a balance above the threshold and does not double up.
      expect(billing.purchase.mock.invocationCallOrder[0]).toBeLessThan(
        billing.setAutoTopUp.mock.invocationCallOrder[0] ?? 0,
      );
    },
  );

  it("keys a repeated first reload the same, so billing charges it once", async () => {
    billing.account.mockResolvedValue(customer({ purchases: [] }));
    await setOrganizationAutoReload(owner, { enabled: true, ...settings });
    await setOrganizationAutoReload(owner, { enabled: true, ...settings });

    const [first, second] = billing.purchase.mock.calls.map(([, b]) => b.id);
    expect(first).toBe(second);
  });

  it("does not buy again when a retry's purchase already landed", async () => {
    // The failed-reload notice is still up (the control write failed after
    // the charge), but the credits are there.
    billing.account.mockResolvedValue(
      customer({
        autoTopUps: saved(true, {
          failure: { reason: "charge_failed", at: 1 },
        }),
      }),
    );

    await setOrganizationAutoReload(owner, { enabled: true, ...settings });

    expect(billing.purchase).not.toHaveBeenCalled();
    expect(billing.setAutoTopUp).toHaveBeenCalledOnce();
  });

  it("sends a charge that got no answer to the balance, not to a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    billing.account.mockResolvedValue(customer({ purchases: [] }));
    billing.purchase.mockResolvedValueOnce({ state: "uncertain" });

    await expect(
      setOrganizationAutoReload(owner, { enabled: true, ...settings }),
    ).rejects.toMatchObject({ code: "PAYMENT_ACTION_REQUIRED" });
    expect(billing.setAutoTopUp).not.toHaveBeenCalled();
  });

  it("tells the bank's confirmation apart from a card that cannot be charged", async () => {
    billing.account.mockResolvedValue(customer({ purchases: [] }));
    billing.purchase.mockResolvedValueOnce({
      state: "action_required",
      code: "3ds_required",
      reason: "SCA",
    });
    await expect(
      setOrganizationAutoReload(owner, { enabled: true, ...settings }),
    ).rejects.toMatchObject({ code: "PAYMENT_ACTION_REQUIRED" });

    billing.purchase.mockResolvedValueOnce({
      state: "action_required",
      code: "payment_failed",
      reason: "declined",
    });
    await expect(
      setOrganizationAutoReload(owner, { enabled: true, ...settings }),
    ).rejects.toMatchObject({ code: "PAYMENT_METHOD_REQUIRED" });
    expect(billing.setAutoTopUp).not.toHaveBeenCalled();
  });

  it("needs a card, on any plan, to turn on, but not to turn off", async () => {
    billing.account.mockResolvedValueOnce(
      customer({ hasPaymentMethod: false }),
    );
    await expect(
      setOrganizationAutoReload(owner, { enabled: true, ...settings }),
    ).rejects.toMatchObject({ code: "PAYMENT_METHOD_REQUIRED" });
    expect(billing.purchase).not.toHaveBeenCalled();
    expect(billing.setAutoTopUp).not.toHaveBeenCalled();

    billing.account.mockResolvedValueOnce(
      customer({ flags: {}, hasPaymentMethod: false, autoTopUps: saved(true) }),
    );
    await setOrganizationAutoReload(owner, { enabled: false });
    // The saved amounts stay for turning it back on.
    expect(billing.setAutoTopUp).toHaveBeenCalledWith(
      owner,
      expect.objectContaining({
        enabled: false,
        quantity: 30000,
        budget: 120000,
      }),
    );
  });

  it("refuses a budget the cycle's spend has as good as reached, charging nothing", async () => {
    // $96.40 spent under the saved $120 budget, balance at the threshold:
    // turning on with a $100 budget would buy a reload that cannot be used.
    billing.account.mockResolvedValue(
      customer({
        autoTopUps: saved(false, { budget: { limit: 120000, used: 96400 } }),
        balances: { [feature]: balance(2000) },
      }),
    );

    await expect(
      setOrganizationAutoReload(owner, { enabled: true, ...settings }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(billing.purchase).not.toHaveBeenCalled();
    expect(billing.setAutoTopUp).not.toHaveBeenCalled();
  });

  it("only lets the owner change auto-reload", async () => {
    await expect(
      setOrganizationAutoReload(
        { ...owner, role: "member" },
        { enabled: true, ...settings },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(billing.account).not.toHaveBeenCalled();
  });
});

describe("disableAutoReloadIfUnpaid", () => {
  it("turns auto-reload off when the paid plan is gone, and leaves a paying customer alone", async () => {
    billing.account.mockResolvedValueOnce(
      customer({ flags: {}, autoTopUps: saved(true) }),
    );
    await disableAutoReloadIfUnpaid("org_1");
    expect(billing.autoTopUpOff).toHaveBeenCalledWith("org_1", feature);

    billing.account.mockResolvedValueOnce(
      customer({ autoTopUps: saved(true) }),
    );
    await disableAutoReloadIfUnpaid("org_1");
    expect(billing.autoTopUpOff).toHaveBeenCalledOnce();
  });
});

const failed = (reason: string) => ({
  organizationId: "org_1",
  ok: false,
  reason,
});

describe("handleAutoReloadEvent", () => {
  it("emails whoever can fix a declined card", async () => {
    await handleAutoReloadEvent(failed("charge_failed"));

    expect(sendLoopsEventMock).toHaveBeenCalledOnce();
    expect(sendLoopsEventMock.mock.calls[0]?.[0]).toMatchObject({
      payload: {
        email: "owner@example.com",
        eventName: "auto_reload_failed",
        eventProperties: { reason: "charge_failed" },
      },
    });
  });

  it("logs a failure on our side or the purchase backstop without blaming the card", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await handleAutoReloadEvent(failed("configuration_unavailable"));
    await handleAutoReloadEvent(failed("purchase_limit_reached"));

    expect(sendLoopsEventMock).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("emails no one when a reload goes through", async () => {
    await handleAutoReloadEvent({
      organizationId: "org_1",
      ok: true,
      reason: null,
    });

    expect(sendLoopsEventMock).not.toHaveBeenCalled();
  });
});
