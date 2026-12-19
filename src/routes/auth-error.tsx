import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { PRODUCT_NAME } from "@/shared/branding";
import { z } from "zod";
import { Button } from "@/client/components/ui/button";
import { AuthPageCard, AuthPageShell } from "@/client/features/auth/AuthPage";
import { googleAuthErrorCopy } from "@/client/features/integrations/googleAuthErrorCopy";
import { pageHead } from "@/client/lib/pageHead";
import {
  usesZitadelClient,
  zitadelSignOutUrl,
} from "@/client/features/zitadel/zitadel";
import { zitadelErrorCopy } from "@/client/features/zitadel/errorCopy";

const authErrorSearchSchema = z.object({
  error: z.string().optional(),
});

export const Route = createFileRoute("/auth-error")({
  head: () =>
    pageHead(
      "Connection error",
      "Sign-in could not finish. Try again or contact support.",
    ),
  validateSearch: authErrorSearchSchema,
  component: AuthErrorPage,
});

/**
 * Landing page for OAuth failures that can't be routed back to the page that
 * started the flow: Better Auth sign-in failures (wired via
 * `onAPIError.errorURL` in auth.ts) and Search Console / Analytics callbacks
 * whose state can't be verified (googleOAuth.ts). Link failures that can be
 * attributed to a specific flow return to the connect surface instead.
 */
// Retry a replaced sign-in at most once per this window, so a real cookie
// problem still shows the error instead of looping.
const STATE_RETRY_KEY = "zitadel-state-retry";
const STATE_RETRY_WINDOW_MS = 60_000;

function AuthErrorPage() {
  const { error } = Route.useSearch();
  useStateMismatchRetry(error);
  const copy =
    (usesZitadelClient() && zitadelErrorCopy(error)) ||
    googleAuthErrorCopy(error ?? "unknown");

  return (
    <AuthPageShell>
      <AuthPageCard
        title={copy.title}
        helperText={copy.description}
        footer={
          error ? (
            <p className="font-mono text-xs text-muted-foreground">
              Code: {error}
            </p>
          ) : undefined
        }
      >
        <Button
          // With Zitadel, "/" would sign the same person in again and land
          // here; ending the Zitadel session lets them pick another account.
          {...(usesZitadelClient()
            ? { onClick: () => window.location.assign(zitadelSignOutUrl()) }
            : { nativeButton: false, render: <Link to="/" /> })}
          variant="secondary"
          className="w-full"
        >
          {usesZitadelClient()
            ? "Sign out and use another account"
            : `Back to ${PRODUCT_NAME}`}
        </Button>
      </AuthPageCard>
    </AuthPageShell>
  );
}

/**
 * Every signed-out Waypoint visit starts a fresh Zitadel sign-in, which
 * replaces the one state cookie, so finishing an older login tab fails with
 * state_mismatch. Start over once: Zitadel's own session makes it silent.
 */
function useStateMismatchRetry(error: string | undefined) {
  useEffect(() => {
    if (!usesZitadelClient() || error !== "state_mismatch") return;
    const last = Number(sessionStorage.getItem(STATE_RETRY_KEY) ?? 0);
    if (Date.now() - last < STATE_RETRY_WINDOW_MS) return;
    sessionStorage.setItem(STATE_RETRY_KEY, String(Date.now()));
    window.location.replace("/sign-in");
  }, [error]);
}
