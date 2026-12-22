import type { BetterAuthOptions } from "better-auth";
import { validateAuthorizationCode } from "better-auth/oauth2";
import { genericOAuth } from "better-auth/plugins";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { isHostedAuthMode } from "@/lib/auth-mode";
import { PRODUCT_NAME } from "@/shared/branding";
import { ZITADEL_PROVIDER_ID } from "@/shared/zitadel";
import { readWorkspace } from "./workspace";

// Allowed clock difference between Zitadel and us when checking the token.
const CLOCK_SKEW_SECONDS = 5;

const HOUR_SECONDS = 3600;
const DEFAULT_SESSION_HOURS = 12;
const sessionHours = (env: ZitadelEnv) => {
  const hours = Number(env.ZITADEL_SESSION_HOURS);
  return hours > 0 ? hours : DEFAULT_SESSION_HOURS;
};

type ZitadelEnv = {
  ZITADEL_SESSION_HOURS?: string;
  ZITADEL_ISSUER?: string;
  ZITADEL_PRIVATE_URL?: string;
  ZITADEL_CLIENT_ID?: string;
  ZITADEL_CLIENT_SECRET?: string;
};

/**
 * Zitadel sign-in is on when its issuer and client are set. Half a setup
 * throws: the client would send everyone to a provider the server lacks.
 */
function zitadelSettings(env: ZitadelEnv) {
  const issuer = env.ZITADEL_ISSUER?.trim().replace(/\/$/, "");
  const clientId = env.ZITADEL_CLIENT_ID?.trim();
  const clientSecret = env.ZITADEL_CLIENT_SECRET?.trim();
  if (!issuer && !clientId && !clientSecret) return null;
  if (!issuer || !clientId || !clientSecret) {
    throw new Error(
      "Zitadel needs ZITADEL_ISSUER, _CLIENT_ID and _CLIENT_SECRET",
    );
  }
  // Zitadel is not public: only the browser's authorize step uses the issuer.
  // Server calls go to the private address, and these headers tell Zitadel
  // which instance (the issuer's) they are for.
  const { host, protocol } = new URL(issuer);
  return {
    issuer,
    clientId,
    clientSecret,
    privateBase: env.ZITADEL_PRIVATE_URL?.trim().replace(/\/$/, "") || issuer,
    headers: {
      "x-forwarded-host": host,
      "x-forwarded-proto": protocol.slice(0, -1),
    },
  };
}

/** The one switch: Zitadel owns sign-in, and so who is on which team. */
export const zitadelOn = (env: ZitadelEnv & { AUTH_MODE?: string }) =>
  isHostedAuthMode(env.AUTH_MODE) && zitadelSettings(env) !== null;

/**
 * "Sign in with Zitadel": OpenID Connect code flow with PKCE. Zitadel owns
 * the person and their company; the verified ID token is kept on the account
 * row so the session hook (./workspace.ts) can map its organization and role.
 */
export function zitadelSignInPlugins(env: ZitadelEnv) {
  const settings = zitadelSettings(env);
  if (!settings) return [];
  const { issuer, clientId, clientSecret, privateBase, headers } = settings;
  const jwks = createRemoteJWKSet(new URL(`${privateBase}/oauth/v2/keys`), {
    headers,
  });

  return [
    genericOAuth({
      config: [
        {
          providerId: ZITADEL_PROVIDER_ID,
          clientId,
          clientSecret,
          authorizationUrl: `${issuer}/oauth/v2/authorize`,
          tokenUrl: `${privateBase}/oauth/v2/token`,
          issuer,
          scopes: [
            "openid",
            "profile",
            "email",
            "urn:zitadel:iam:user:resourceowner",
          ],
          pkce: true,
          getToken: async ({ code, redirectURI, codeVerifier }) => {
            const tokens = await validateAuthorizationCode({
              code,
              codeVerifier,
              redirectURI,
              options: { clientId, clientSecret },
              tokenEndpoint: `${privateBase}/oauth/v2/token`,
              authentication: "post",
              headers,
            });
            if (!tokens.idToken) {
              throw new Error("Zitadel returned no ID token");
            }
            const { payload } = await jwtVerify(tokens.idToken, jwks, {
              issuer,
              audience: clientId,
              algorithms: ["RS256"],
              requiredClaims: ["sub", "exp", "iat"],
              clockTolerance: CLOCK_SKEW_SECONDS,
            });
            // Only the ID token is stored: nothing here calls Zitadel later.
            return { idToken: tokens.idToken, raw: payload };
          },
          // Only a verified email and a company are needed for the user row,
          // which mirrors the Zitadel user. Access (a Waypoint role, the
          // owner first, room on the plan) is decided as the session is
          // made (./workspace.ts), so each refusal has its own code.
          getUserInfo: (tokens) => {
            const workspace = readWorkspace(tokens.raw);
            if (!workspace) return Promise.resolve(null);
            const { sub, email, name, picture } = workspace;
            return Promise.resolve({
              id: sub,
              email,
              emailVerified: true,
              name: name || email.split("@")[0] || `${PRODUCT_NAME} User`,
              image: picture,
            });
          },
        },
      ],
    }),
  ];
}

/**
 * What Zitadel turns off: other sign-ins and account linking. Each user then
 * has exactly one Zitadel identity, which ./workspace.ts relies on, and a
 * Zitadel account can never take over an existing user by email.
 */
export const zitadelOnly = (
  base: Required<
    Pick<BetterAuthOptions, "account" | "disabledPaths" | "session">
  >,
  env: ZitadelEnv,
) => ({
  socialProviders: {},
  account: {
    ...base.account,
    accountLinking: {
      ...base.account.accountLinking,
      disableImplicitLinking: true,
    },
  },
  // Leaving would leave a person with no company, and Waypoint would make
  // one outside Zitadel; Zitadel removes people instead.
  disabledPaths: [
    ...base.disabledPaths,
    "/oauth2/link",
    "/link-social",
    "/organization/leave",
  ],
  // Backstop for a revocation event that never arrived (./events.ts): the
  // person signs in again this often, and that re-checks their role.
  session: {
    ...base.session,
    expiresIn: sessionHours(env) * HOUR_SECONDS,
    disableSessionRefresh: true,
  },
});
