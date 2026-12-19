import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { memoryAdapter } from "better-auth/adapters/memory";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));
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
// The refusal the session hook (src/server/zitadel/workspace.ts) makes.
let refusal: string | null = null;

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
    session: {
      create: {
        before: async () => {
          if (refusal) throw new APIError("FORBIDDEN", { code: refusal });
        },
      },
    },
    user: {
      create: {
        before: async (user, ctx) => ({
          data: { ...user, ...termsAcceptance(ctx, new Date()) },
        }),
      },
    },
  },
});

beforeEach(() => {
  refusal = null;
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

it("refuses an unverified email or no company before any user row", async () => {
  const unverified = await signIn("z-1", { email_verified: false });
  const noCompany = await signIn("z-2", {
    "urn:zitadel:iam:user:resourceowner:id": "",
  });
  for (const location of [unverified, noCompany]) {
    expect(location.searchParams.get("error")).toBe("user_info_is_missing");
  }
  expect(db.user).toEqual([]);
});

it("sends an access refusal to the error page with its own code and no session", async () => {
  refusal = "zitadel_no_role";
  const location = await signIn("z-3");
  expect(location.searchParams.get("error")).toBe("zitadel_no_role");
  expect(db.session).toEqual([]);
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
