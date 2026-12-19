import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
const planFull = vi.hoisted(() => ({ value: false }));
vi.mock("@/server/billing/plan-limits", async () => {
  const { AppError } = await import("@/server/lib/errors");
  return {
    assertCanAddMember: async () => {
      if (planFull.value) throw new AppError("PLAN_LIMIT_REACHED", "Full");
    },
  };
});
const { zitadelOnly, zitadelSignInPlugins } = await import("./sign-in");
const { termsAcceptance } = await import("./workspace");

const ISSUER = "https://login.example.com";
const PRIVATE = "http://127.0.0.1:9";
const CLIENT_ID = "waypoint-client";
const ORG = "org-1";
const SECRET_LENGTH = 32;
const TWO_HOURS_SECONDS = 7200;
const key = await generateKeyPair("RS256");
const jwks = { keys: [{ ...(await exportJWK(key.publicKey)), kid: "k1" }] };

type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let idToken = "";
const calls: Request[] = [];

const auth = betterAuth({
  baseURL: "http://localhost",
  secret: "x".repeat(SECRET_LENGTH),
  database: memoryAdapter(db),
  user: {
    additionalFields: {
      termsAcceptedVersion: { type: "string", required: false },
    },
  },
  plugins: zitadelSignInPlugins({
    ZITADEL_ISSUER: ISSUER,
    ZITADEL_PRIVATE_URL: PRIVATE,
    ZITADEL_CLIENT_ID: CLIENT_ID,
    ZITADEL_CLIENT_SECRET: "s3cret",
  }),
  ...zitadelOnly(
    {
      account: { accountLinking: { allowDifferentEmails: true } },
      disabledPaths: [],
      session: {},
    },
    {},
  ),
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => ({
          data: { ...user, ...termsAcceptance(ctx, new Date()) },
        }),
      },
    },
  },
});

beforeEach(async () => {
  planFull.value = false;
  await testDb.client.executeMultiple(
    "DELETE FROM zitadel_organizations; DELETE FROM member; DELETE FROM organization;",
  );
  for (const table of ["user", "account", "session", "verification"]) {
    db[table] = [];
  }
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      calls.push(request);
      if (request.url.endsWith("/oauth/v2/keys")) return Response.json(jwks);
      return Response.json({ id_token: idToken, token_type: "Bearer" });
    },
  );
});

const owner = { owner: { [ORG]: "example.com" } };

/** One Zitadel sign-in; returns where the callback redirects. */
async function signIn(sub: string, claims: Record<string, unknown> = {}) {
  const started = await auth.handler(
    new Request("http://localhost/api/auth/sign-in/oauth2", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "zitadel", callbackURL: "/app" }),
    }),
  );
  const { url } = await started.json<{ url: string }>();
  const state = new URL(url).searchParams.get("state");
  idToken = await new SignJWT({
    email: "ada@example.com",
    email_verified: true,
    "urn:zitadel:iam:user:resourceowner:id": ORG,
    "urn:zitadel:iam:org:project:roles": owner,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(ISSUER)
    .setAudience(CLIENT_ID)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key.privateKey);
  const callback = await auth.handler(
    new Request(
      `http://localhost/api/auth/oauth2/callback/zitadel?code=c&state=${state}`,
      {
        headers: {
          cookie: started.headers
            .getSetCookie()
            .map((cookie) => cookie.split(";")[0])
            .join("; "),
        },
      },
    ),
  );
  return new URL(callback.headers.get("location") ?? "", "http://localhost");
}

it("signs in through the private address, as the public issuer", async () => {
  expect((await signIn("z-1")).pathname).toBe("/app");
  expect(calls.map((call) => new URL(call.url).origin)).toEqual([
    PRIVATE,
    PRIVATE,
  ]);
  for (const call of calls) {
    expect(call.headers.get("x-forwarded-host")).toBe("login.example.com");
  }
  expect(db.account).toMatchObject([
    { providerId: "zitadel", accountId: "z-1" },
  ]);
});

it("never takes over an existing user by email", async () => {
  db.user = [
    {
      id: "victim",
      email: "ada@example.com",
      emailVerified: true,
      name: "Ada",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
  const location = await signIn("attacker");
  expect(location.searchParams.get("error")).toBe("account_not_linked");
  expect(db.account).toEqual([]);
  expect(db.session).toEqual([]);
});

it("signs a returning person in by their Zitadel id", async () => {
  await signIn("z-1");
  expect((await signIn("z-1")).pathname).toBe("/app");
  expect(db.user).toHaveLength(1);
  expect(db.account).toHaveLength(1);
});

it.each([
  ["/oauth2/link", { providerId: "zitadel" }],
  ["/link-social", { provider: "zitadel" }],
])(
  "offers no way to link a second Zitadel identity (%s)",
  async (path, body) => {
    const linked = await auth.handler(
      new Request(`http://localhost/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...body, callbackURL: "/app" }),
      }),
    );
    expect(linked.status).toBe(404);
  },
);

it("refuses a person with no role or an unverified email", async () => {
  await signIn("z-1", { "urn:zitadel:iam:org:project:roles": {} });
  await signIn("z-2", { email_verified: false });
  expect(db.user).toEqual([]);
});

it("records no terms acceptance for a Zitadel sign-up", async () => {
  await signIn("z-1");
  expect(db.user?.[0]?.termsAcceptedVersion).toBeUndefined();
  expect(
    termsAcceptance({ path: "/sign-up/email" }, new Date()),
  ).toHaveProperty("termsAcceptedVersion");
});

it("refuses half a setup", () => {
  expect(() => zitadelSignInPlugins({ ZITADEL_ISSUER: ISSUER })).toThrow();
  expect(zitadelSignInPlugins({})).toEqual([]);
});

it("ends sessions on a fixed clock, so sign-in re-checks the role", () => {
  expect(
    zitadelOnly(
      { account: {}, disabledPaths: [], session: {} },
      { ZITADEL_SESSION_HOURS: "2" },
    ).session,
  ).toEqual({ expiresIn: TWO_HOURS_SECONDS, disableSessionRefresh: true });
});

describe("before any user row is written", () => {
  const member = { member: { [ORG]: "example.com" } };

  it("refuses a teammate until the owner brings the company in", async () => {
    const location = await signIn("z-bob", {
      "urn:zitadel:iam:org:project:roles": member,
    });
    expect(location.searchParams.get("error")).toBe("user_info_is_missing");
    expect(db.user).toEqual([]);
  });

  it("refuses a newcomer when the company's plan is full", async () => {
    await testDb.client.executeMultiple(`
      INSERT INTO organization (id, name, slug, created_at) VALUES ('w', 'W', 'w', 0);
      INSERT INTO zitadel_organizations (zitadel_org_id, organization_id) VALUES ('${ORG}', 'w');
    `);
    planFull.value = true;
    await signIn("z-bob", { "urn:zitadel:iam:org:project:roles": member });
    expect(db.user).toEqual([]);
    planFull.value = false;
    expect(
      (await signIn("z-bob", { "urn:zitadel:iam:org:project:roles": member }))
        .pathname,
    ).toBe("/app");
  });
});
