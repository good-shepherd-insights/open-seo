import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTUMN_PAID_PLAN_ID,
  AUTUMN_PLAN_TOP_UP_PLAN_ID,
  AUTUMN_SEO_DATA_TOP_UP_PLAN_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
} from "@/shared/billing";

const { checkoutMock, portalMock, hasPaidPlanMock } = vi.hoisted(() => ({
  checkoutMock: vi.fn(),
  portalMock: vi.fn(),
  hasPaidPlanMock: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({
  billing: { checkout: checkoutMock, portal: portalMock },
}));
vi.mock("@/server/billing/subscription", () => ({
  customerHasPaidPlan: hasPaidPlanMock,
}));

import {
  createBillingPortalUrl,
  createPlanCheckoutUrl,
  createTopUpCheckoutUrl,
} from "./checkout";

const origin = "https://app.example.com";
const owner = { organizationId: "org_1", role: "owner", userId: "user_1" };

beforeEach(() => {
  checkoutMock.mockResolvedValue({ url: "https://checkout/session" });
  portalMock.mockResolvedValue({ url: "https://portal/session" });
  hasPaidPlanMock.mockResolvedValue(false);
});

describe("billing checkout links", () => {
  it("create a plan checkout that bills only after the customer confirms", async () => {
    await expect(
      createPlanCheckoutUrl(owner, {
        planId: AUTUMN_PAID_PLAN_ID,
        // An off-site redirect falls back to the app home.
        redirectTo: "//evil.example",
        origin,
      }),
    ).resolves.toBe("https://checkout/session");
    // As the signed-in person: billing checks their role and organization.
    expect(checkoutMock).toHaveBeenCalledWith(owner, {
      plan: AUTUMN_PAID_PLAN_ID,
      successUrl: `${origin}/subscribe?checkout=success&redirect=%2F`,
    });
  });

  it("refuses a paying organization, since tier changes go through the plan upgrade", async () => {
    hasPaidPlanMock.mockResolvedValue(true);

    await expect(
      createPlanCheckoutUrl(owner, {
        planId: AUTUMN_PAID_PLAN_ID,
        redirectTo: "/billing",
        origin,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(checkoutMock).not.toHaveBeenCalled();
  });

  it("sells Plan holders credits at the Plan's pack discounts", async () => {
    hasPaidPlanMock.mockResolvedValue(true);
    await createTopUpCheckoutUrl(owner, { amountUsd: 25, origin });

    expect(checkoutMock).toHaveBeenCalledWith(
      owner,
      expect.objectContaining({ plan: AUTUMN_PLAN_TOP_UP_PLAN_ID }),
    );
  });

  it("buys the chosen dollars of top-up credits", async () => {
    await createTopUpCheckoutUrl(owner, { amountUsd: 25, origin });

    expect(checkoutMock).toHaveBeenCalledWith(owner, {
      plan: AUTUMN_SEO_DATA_TOP_UP_PLAN_ID,
      successUrl: `${origin}/billing`,
      quantities: { [AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID]: 25_000 },
    });
  });

  it("returns from the portal to the app page that opened it", async () => {
    await createBillingPortalUrl(owner, {
      returnTo: "/billing/fix-payment?returned=true",
      origin,
    });

    expect(portalMock).toHaveBeenCalledWith(
      owner,
      `${origin}/billing/fix-payment?returned=true`,
    );
  });

  it("only lets the owner start a checkout or open the portal", async () => {
    const member = {
      organizationId: "org_1",
      role: "member",
      userId: "user_2",
    };

    await expect(
      createPlanCheckoutUrl(member, {
        planId: AUTUMN_PAID_PLAN_ID,
        redirectTo: "/",
        origin,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createTopUpCheckoutUrl(member, { amountUsd: 25, origin }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createBillingPortalUrl(member, { returnTo: "/billing", origin }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(checkoutMock).not.toHaveBeenCalled();
    expect(portalMock).not.toHaveBeenCalled();
  });
});
