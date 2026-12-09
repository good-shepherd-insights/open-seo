import { useMutation } from "@tanstack/react-query";
import { ErrorState } from "@/client/components/ErrorState";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { BILLING_ROUTE } from "@/shared/billing";
import {
  createBillingPortalSession,
  createSamAddonCheckout,
} from "@/serverFunctions/billing";

/** The SAM add-on: sold to Free and Plan organizations alike. */
export function SamAddonCard({
  active,
  canManage,
}: {
  active: boolean;
  canManage: boolean;
}) {
  // Each ends by sending the browser to Stripe, so it stays pending.
  const open = useMutation({
    mutationFn: async () => {
      window.location.assign(
        active
          ? await createBillingPortalSession({
              data: { returnTo: BILLING_ROUTE },
            })
          : await createSamAddonCheckout(),
      );
      await new Promise(() => {});
    },
  });

  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle className="font-medium text-foreground/80">
          <h2>SAM</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-xl font-medium tracking-tight">
            {active ? "Active" : "$99.99/month"}
          </p>
          <p className="text-muted-foreground">
            Includes $20 of SAM credits each month
          </p>
        </div>
        {canManage ? (
          <Button
            variant={active ? "outline" : "default"}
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
