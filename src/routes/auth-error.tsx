import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { PRODUCT_NAME } from "@/shared/branding";
import { z } from "zod";
import { Button } from "@/client/components/ui/button";
import { AuthPageCard, AuthPageShell } from "@/client/features/auth/AuthPage";
import { googleAuthErrorCopy } from "@/client/features/integrations/googleAuthErrorCopy";
import { pageHead } from "@/client/lib/pageHead";
import {
  shouldRestartSignIn,
  usesZitadelClient,
  zitadelSignOutUrl,
} from "@/client/features/zitadel/zitadel";
import { useSession } from "@/lib/auth-client";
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
const RESTART_KEY = "zitadel-sign-in-restart";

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

/** Starts a replaced Zitadel sign-in over (see shouldRestartSignIn). */
function useStateMismatchRetry(error: string | undefined) {
  const { data: session, isPending } = useSession();
  useEffect(() => {
    if (!usesZitadelClient() || isPending) return;
    const restart = shouldRestartSignIn({
      error,
      signedIn: Boolean(session),
      lastRestart: Number(sessionStorage.getItem(RESTART_KEY) ?? 0),
      now: Date.now(),
    });
    if (!restart) return;
    sessionStorage.setItem(RESTART_KEY, String(Date.now()));
    window.location.replace("/sign-in");
  }, [error, isPending, session]);
}
