import { createAuthClient } from "better-auth/react";
import { apiKeyClient } from "@better-auth/api-key/client";
import {
  genericOAuthClient,
  inferAdditionalFields,
  organizationClient,
} from "better-auth/client/plugins";
import { clearLastProjectId } from "@/client/lib/active-project";
import { captureClientEvent, resetAnalyticsUser } from "@/client/lib/posthog";
import { userAdditionalFields } from "@/lib/auth-options";
import { orgAccessControl, orgRoles } from "@/lib/org-permissions";
import { getSignInHrefForLocation } from "@/lib/auth-redirect";
import { getZitadelSignOutHints } from "@/serverFunctions/sign-out";
import {
  usesZitadelClient,
  zitadelSignOutUrl,
} from "@/client/features/zitadel/zitadel";

export const authClient = createAuthClient({
  baseURL: typeof window !== "undefined" ? window.location.origin : "",
  plugins: [
    apiKeyClient(),
    // ac/roles must match the server plugin exactly, otherwise the client's
    // synchronous checkRolePermission evaluates against the defaults and
    // disagrees with the server.
    organizationClient({ ac: orgAccessControl, roles: orgRoles }),
    inferAdditionalFields({ user: userAdditionalFields }),
    // signIn.oauth2, for Sign in with ChatGPT or Zitadel (hosted only).
    genericOAuthClient(),
  ],
});

export const { useSession } = authClient;

export function signOutAndRedirect() {
  const signInHref = getSignInHrefForLocation(window.location);
  captureClientEvent("auth:sign_out");
  resetAnalyticsUser();
  // The remembered project belongs to this account. Left behind, it would
  // open the next account straight into the app shell, past the onboarding
  // gate in the app layout.
  clearLastProjectId();
  // The Openfort SDK remembers its user and wallet; left behind, the next
  // account on this browser would try to open this one's wallet.
  for (const key of Object.keys(localStorage)) {
    if (key.includes("openfort")) localStorage.removeItem(key);
  }
  // Read before signing out: the hints need the session. Without them
  // Zitadel still signs out, only less precisely.
  const hints = usesZitadelClient()
    ? getZitadelSignOutHints().catch(() => ({}))
    : Promise.resolve({});
  void hints.then((found) =>
    authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          window.location.assign(
            usesZitadelClient() ? zitadelSignOutUrl(found) : signInHref,
          );
        },
      },
    }),
  );
}
