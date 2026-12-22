import { useMutation } from "@tanstack/react-query";
import { ErrorState } from "@/client/components/ErrorState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { SAM_ADDON_OFFER } from "@/client/features/billing/plan-offers";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { BILLING_ROUTE, formatUsd } from "@/shared/billing";
import {
  createBillingPortalSession,
  createSamAddonCheckout,
} from "@/serverFunctions/billing";
import { markPurchaseStarted } from "./purchaseStarted";

/**
 * Opens SAM's checkout, or the billing portal when SAM is already on.
 * `returnTo` (a path on this app) is where Stripe sends the buyer back.
 */
export function useSamAddonCheckout(active = false) {
  // Each ends by sending the browser to Stripe, so it stays pending.
  return useMutation({
    mutationFn: async (returnTo?: string) => {
      if (!active) markPurchaseStarted("sam");
      window.location.assign(
        active
          ? await createBillingPortalSession({
              data: { returnTo: BILLING_ROUTE },
            })
          : await createSamAddonCheckout({ data: { returnTo } }),
      );
      await new Promise(() => {});
    },
  });
}

/** The SAM add-on: sold to Free and Plan organizations alike. */
export function SamAddonCard({
  active,
  canManage,
}: {
  active: boolean;
  canManage: boolean;
}) {
  const open = useSamAddonCheckout(active);

  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle>
          <h2>SAM</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          {active ? (
            <Badge variant="success" className="mb-1">
              Active
            </Badge>
          ) : (
            <p className="text-xl font-bold tracking-[-0.02em] tabular-nums">
              {formatUsd(SAM_ADDON_OFFER.priceUsd)}/month
            </p>
          )}
          <p className="text-muted-foreground">
            Includes {formatUsd(SAM_ADDON_OFFER.monthlyCreditsUsd)} of SAM
            credits each month
          </p>
        </div>
        {canManage ? (
          <Button
            variant={active ? "outline" : "ink"}
            pending={open.isPending}
            disabled={open.isPending}
            onClick={() => open.mutate()}
          >
            {active ? "Manage SAM" : "Add SAM"}
          </Button>
        ) : null}
        {open.isError ? (
          <ErrorState
            variant="inline"
            message={getStandardErrorMessage(
              open.error,
              "We couldn't open Stripe. Please try again.",
            )}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
