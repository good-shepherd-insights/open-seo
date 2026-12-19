import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { toAuthCallbackURL } from "@/lib/auth-redirect";
import { ZITADEL_PROVIDER_ID } from "@/shared/zitadel";
import { usesZitadelClient } from "./zitadel";

/**
 * Zitadel owns sign-in and sign-up: once the session check finds nobody
 * signed in, go straight to it. Returns whether Zitadel is on.
 */
export function useZitadelSignIn(redirectTo: string, waiting: boolean) {
  const zitadel = usesZitadelClient();
  useEffect(() => {
    if (!zitadel || waiting) return;
    void authClient.signIn
      .oauth2({
        providerId: ZITADEL_PROVIDER_ID,
        callbackURL: toAuthCallbackURL(redirectTo),
      })
      .then(({ error }) => error && window.location.assign("/auth-error"))
      .catch(() => window.location.assign("/auth-error"));
  }, [zitadel, waiting, redirectTo]);
  return zitadel;
}
