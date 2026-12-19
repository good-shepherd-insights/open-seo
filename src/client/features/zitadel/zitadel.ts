import { isHostedClientAuthMode } from "@/lib/auth-mode";

const ISSUER = import.meta.env.ZITADEL_ISSUER?.trim().replace(/\/$/, "");
const CLIENT_ID = import.meta.env.ZITADEL_CLIENT_ID?.trim();

/** Whether Zitadel owns sign-in (src/server/zitadel/sign-in.ts). */
export const usesZitadelClient = () =>
  isHostedClientAuthMode() && Boolean(ISSUER && CLIENT_ID);

/**
 * Zitadel's sign-out: ends the Zitadel session too, or the next sign-in would
 * silently reuse it. Zitadel only returns to the registered /sign-in.
 */
export const zitadelSignOutUrl = (
  hints: { id_token_hint?: string; logout_hint?: string } = {},
) =>
  `${ISSUER}/oidc/v1/end_session?${new URLSearchParams({
    client_id: CLIENT_ID ?? "",
    post_logout_redirect_uri: `${window.location.origin}/sign-in`,
    ...hints,
  })}`;

// Retry a replaced sign-in at most once in this window, so a real cookie
// problem still shows its error instead of looping.
const RESTART_WINDOW_MS = 60_000;

/**
 * Every signed-out visit starts a fresh Zitadel sign-in, which replaces the
 * one state cookie, so finishing an older login tab fails with
 * state_mismatch; starting over is silent on Zitadel's session. Only for
 * someone signed out: a signed-in person's state_mismatch is a Search
 * Console or Bing connect, whose error must show.
 */
export const shouldRestartSignIn = (args: {
  error: string | undefined;
  signedIn: boolean;
  lastRestart: number;
  now: number;
}) =>
  args.error === "state_mismatch" &&
  !args.signedIn &&
  args.now - args.lastRestart >= RESTART_WINDOW_MS;
