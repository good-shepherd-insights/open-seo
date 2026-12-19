import { UnsecuredJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
const planLimit = vi.hoisted(() => ({ full: false }));
vi.mock("@/server/billing/plan-limits", async () => {
  const { AppError } = await import("@/server/lib/errors");
  return {
    assertCanAddMember: async () => {
      if (planLimit.full) throw new AppError("PLAN_LIMIT_REACHED", "Full");
    },
  };
});
const linkBilling = vi.hoisted(() => vi.fn(async () => ({ org: "org-1" })));
vi.mock("@/server/billing-management/client", () => ({ linkBilling }));
const { isZitadelCallback, readWorkspace, signInZitadelWorkspace } =
  await import("./workspace");

const ORG = "org-1";
const ROLES = "urn:zitadel:iam:org:project:roles";
const claims = (roles: unknown, org = ORG) => ({
  sub: "user-1",
  email: "person@example.com",
  email_verified: true,
  "urn:zitadel:iam:user:resourceowner:id": org,
  [ROLES]: roles,
});
const sql = (statement: string) => testDb.client.execute(statement);

let created = 0;
const api = {
  createOrganization: vi.fn(async (body: { name: string; userId: string }) => {
    const id = `waypoint-${++created}`;
    await sql(
      `INSERT INTO organization (id, name, slug, created_at) VALUES ('${id}', '${body.name}', '${id}', 0)`,
    );
    await sql(
      `INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ('m-${id}', '${id}', '${body.userId}', 'owner', 0)`,
    );
    return { id };
  }),
  addMember: vi.fn(
    async (body: { userId: string; organizationId: string; role: string }) => {
      await sql(
        `INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ('m-${body.userId}', '${body.organizationId}', '${body.userId}', '${body.role}', 0)`,
      );
    },
  ),
};

/** A user who just signed in through Zitadel with these roles. */
async function signedIn(user: string, roles: unknown, accounts = 1) {
  await sql(
    `INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES ('${user}', '${user}', '${user}@example.com', 1, 0, 0)`,
  );
  const token = new UnsecuredJWT(claims(roles)).encode();
  for (let n = 0; n < accounts; n++) {
    await sql(
      `INSERT INTO account (id, account_id, provider_id, user_id, id_token, created_at, updated_at) VALUES ('a-${user}-${n}', '${user}-${n}', 'zitadel', '${user}', '${token}', 0, 0)`,
    );
  }
}
const role = async (user: string) =>
  (
    await sql(
      `SELECT organization_id, role FROM member WHERE user_id = '${user}'`,
    )
  ).rows;

beforeEach(async () => {
  await testDb.client.executeMultiple(
    "DELETE FROM zitadel_organizations; DELETE FROM member; DELETE FROM account; DELETE FROM organization; DELETE FROM user;",
  );
  planLimit.full = false;
  created = 0;
  vi.clearAllMocks();
});

describe("signInZitadelWorkspace", () => {
  it("brings a new company in through its owner", async () => {
    await signedIn("ada", { owner: { [ORG]: "d" } });
    expect(await signInZitadelWorkspace("ada", api)).toEqual({
      organizationId: "waypoint-1",
      firstAccess: true,
    });
    expect(await role("ada")).toMatchObject([
      { organization_id: "waypoint-1", role: "owner" },
    ]);
  });

  it("refuses a non-owner before the company has an owner", async () => {
    await signedIn("bob", { member: { [ORG]: "d" } });
    await expect(signInZitadelWorkspace("bob", api)).rejects.toMatchObject({
      body: { code: "zitadel_owner_first" },
    });
    expect(api.createOrganization).not.toHaveBeenCalled();
  });

  it("adds teammates with their Zitadel role and follows role changes", async () => {
    await signedIn("ada", { owner: { [ORG]: "d" } });
    await signInZitadelWorkspace("ada", api);
    await signedIn("bob", { admin: { [ORG]: "d" } });
    expect(await signInZitadelWorkspace("bob", api)).toEqual({
      organizationId: "waypoint-1",
      firstAccess: true,
    });
    expect(await role("bob")).toMatchObject([{ role: "admin" }]);

    const demoted = new UnsecuredJWT(
      claims({ member: { [ORG]: "d" } }),
    ).encode();
    await sql(
      `UPDATE account SET id_token = '${demoted}' WHERE user_id = 'bob'`,
    );
    expect((await signInZitadelWorkspace("bob", api)).firstAccess).toBe(false);
    expect(await role("bob")).toMatchObject([{ role: "member" }]);
  });

  it("refuses someone their company gave no Waypoint role, with its own code", async () => {
    await signedIn("cy", { viewer: { [ORG]: "d" } });
    await expect(signInZitadelWorkspace("cy", api)).rejects.toMatchObject({
      body: { code: "zitadel_no_role" },
    });
    expect(api.createOrganization).not.toHaveBeenCalled();
  });

  it("refuses a user holding two Zitadel identities", async () => {
    await signedIn("eve", { owner: { [ORG]: "d" } }, 2);
    await expect(signInZitadelWorkspace("eve", api)).rejects.toMatchObject({
      body: { code: "zitadel_identity_invalid" },
    });
  });

  it("refuses a new teammate past the plan's member limit", async () => {
    await signedIn("ada", { owner: { [ORG]: "d" } });
    await signInZitadelWorkspace("ada", api);
    planLimit.full = true;
    await signedIn("bob", { member: { [ORG]: "d" } });
    await expect(signInZitadelWorkspace("bob", api)).rejects.toMatchObject({
      body: { code: "plan_limit_reached" },
    });
  });

  it("links the company for billing, and refuses while billing is down", async () => {
    await signedIn("ada", { owner: { [ORG]: "d" } });
    await signInZitadelWorkspace("ada", api);
    expect(linkBilling).toHaveBeenCalledOnce();

    vi.spyOn(console, "error").mockImplementation(() => {});
    linkBilling.mockRejectedValueOnce(new Error("down"));
    await signedIn("bob", { member: { [ORG]: "d" } });
    await expect(signInZitadelWorkspace("bob", api)).rejects.toMatchObject({
      body: { code: "billing_unavailable" },
    });
    expect(await role("bob")).toEqual([]);
  });
});

describe("readWorkspace", () => {
  it("takes the strongest role granted in the person's own organization", () => {
    const roles = { member: { [ORG]: "d" }, admin: { [ORG]: "d" } };
    expect(readWorkspace(claims(roles))?.role).toBe("admin");
  });

  it("ignores a role granted in another organization", () => {
    const roles = { owner: { "org-2": "d" }, member: { [ORG]: "d" } };
    expect(readWorkspace(claims(roles))?.role).toBe("member");
  });

  it("has no role without a Waypoint role in the person's organization", () => {
    expect(readWorkspace(claims({}))?.role).toBeNull();
    expect(readWorkspace(claims({ viewer: { [ORG]: "d" } }))?.role).toBeNull();
  });

  it("is null without an organization", () => {
    expect(readWorkspace(claims({ owner: { "": "d" } }, ""))).toBeNull();
  });
});

describe("isZitadelCallback", () => {
  const path = "/oauth2/callback/:providerId";
  it("matches only the Zitadel callback", () => {
    expect(isZitadelCallback({ path, params: { providerId: "zitadel" } })).toBe(
      true,
    );
    expect(isZitadelCallback({ path, params: { providerId: "chatgpt" } })).toBe(
      false,
    );
    expect(isZitadelCallback({ path: "/sign-in/email" })).toBe(false);
    expect(isZitadelCallback(undefined)).toBe(false);
  });
});
