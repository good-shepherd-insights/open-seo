import { createServerFn } from "@tanstack/react-start";
import { decodeJwt } from "jose";
import { zitadelIdToken } from "@/server/zitadel/id-token";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";

/**
 * Lets Zitadel end the right session on sign-out: id_token_hint names this
 * app's session, logout_hint the login name (Zitadel login UI v2 only).
 */
export const getZitadelSignOutHints = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const idToken = await zitadelIdToken(context.userId);
    if (!idToken) return {};
    const { preferred_username } = decodeJwt(idToken);
    return {
      id_token_hint: idToken,
      ...(typeof preferred_username === "string" && {
        logout_hint: preferred_username,
      }),
    };
  });
