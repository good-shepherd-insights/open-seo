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
export const zitadelSignOutUrl = () =>
  `${ISSUER}/oidc/v1/end_session?${new URLSearchParams({
    client_id: CLIENT_ID ?? "",
    post_logout_redirect_uri: `${window.location.origin}/sign-in`,
  })}`;
