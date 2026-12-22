import { UnsecuredJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZITADEL_ORG_CLAIM } from "@/shared/zitadel";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
const fetchMock = vi.fn<typeof fetch>();
vi.mock("cloudflare:workers", () => ({
  env: { DATABASE_PROVIDER: "d1", BILLING: { fetch: fetchMock } },
}));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/server/lib/runtime-env", () => ({
  getRequiredEnvValue: async () => "bk_test",
}));
const { billing } = await import("./client");

const sql = (statement: string) => testDb.client.execute(statement);
const owner = { userId: "ada", organizationId: "wp-a" };

beforeEach(async () => {
  await testDb.client.executeMultiple(
    "DELETE FROM zitadel_organizations; DELETE FROM account; DELETE FROM organization; DELETE FROM user;",
  );
  await sql(
    "INSERT INTO organization (id, name, slug, created_at) VALUES ('wp-a', 'A', 'wp-a', 0), ('wp-b', 'B', 'wp-b', 0)",
  );
  await sql(
    "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES ('ada', 'ada', 'ada@example.com', 1, 0, 0)",
  );
  // Ada signed in through Zitadel organization zo-a; wp-b is another
  // Waypoint organization she belongs to, billed as zo-b.
  const token = new UnsecuredJWT({ [ZITADEL_ORG_CLAIM]: "zo-a" }).encode();
  await sql(
    `INSERT INTO account (id, account_id, provider_id, user_id, id_token, created_at, updated_at) VALUES ('a1', 'z-ada', 'zitadel', 'ada', '${token}', 0, 0)`,
  );
  await sql(
    "INSERT INTO zitadel_organizations (zitadel_org_id, organization_id) VALUES ('zo-a', 'wp-a'), ('zo-b', 'wp-b')",
  );
  fetchMock.mockReset();
});

describe("billing client", () => {
  it("acts for the person only in the organization their token bills", async () => {
    fetchMock.mockResolvedValue(Response.json({ url: "https://pay" }));
    await expect(billing.portal(owner, "https://app/billing")).resolves.toEqual(
      { url: "https://pay" },
    );

    await expect(
      billing.portal({ ...owner, organizationId: "wp-b" }, "https://app"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("reads 401 as an expired sign-in only on the person's own calls", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: "unauthorized" }, { status: 401 }),
    );
    await expect(billing.portal(owner, "https://app")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    // A product-key call: the key is wrong, not the person's sign-in.
    await expect(billing.account("wp-a")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });

  it("names a plan the organization has as a conflict, and a refused role as forbidden", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "org already has this plan" }, { status: 409 }),
    );
    await expect(
      billing.checkout(owner, { plan: "base-plan", successUrl: "https://app" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "admin role required" }, { status: 403 }),
    );
    await expect(billing.cancel(owner, "base-plan")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("refuses an organization with no Zitadel organization before calling billing", async () => {
    // No row says which Zitadel organization it is.
    await sql(
      "INSERT INTO organization (id, name, slug, created_at) VALUES ('wp-old', 'Old', 'wp-old', 0)",
    );
    const refused = { code: "BILLING_NOT_LINKED" };
    await expect(billing.account("wp-old")).rejects.toMatchObject(refused);
    await expect(
      billing.portal({ ...owner, organizationId: "wp-old" }, "https://app"),
    ).rejects.toMatchObject(refused);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads billing's own unlinked answer as not linked, not forbidden", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "org not linked" }, { status: 403 }),
    );
    await expect(billing.account("wp-a")).rejects.toMatchObject({
      code: "BILLING_NOT_LINKED",
    });
  });
});
