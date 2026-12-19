import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { ArrowRight } from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { WizardFooter } from "@/client/features/onboarding/WizardFooter";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { createStarterOfferCheckout } from "@/serverFunctions/billing";
import { formatUsd, FREE_CREDITS_USD, STARTER_OFFER } from "@/shared/billing";
import { ONBOARDING_STEPS } from "./onboardingModel";

const OFFER_USD = formatUsd(STARTER_OFFER.priceUsd);
const FREE_USD = formatUsd(FREE_CREDITS_USD);
const OFFER_TOTAL_USD = formatUsd(STARTER_OFFER.totalCreditsUsd);
const OPTIONS = {
  offer: {
    title: `${OFFER_TOTAL_USD} of credits`,
    price: `${OFFER_USD} once`,
    note: `${STARTER_OFFER.totalCreditsUsd / FREE_CREDITS_USD} times the free credits. A one-time charge, not a subscription.`,
    badge: "Best value",
  },
  free: {
    title: `${FREE_USD} of credits`,
    price: "Free",
    note: "No card needed. You can buy more anytime.",
    badge: null,
  },
} as const;

/**
 * Third onboarding step: start with Free's credits, or pay STARTER_OFFER's
 * price once for more. Stripe returns here with `credits` set to paid or
 * canceled.
 */
export function CreditOnboardingStep({
  credits,
  onNext,
  onBack,
}: {
  credits?: "paid" | "canceled";
  onNext: () => void;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [pick, setPick] = useState<keyof typeof OPTIONS>("offer");
  const { totalRemaining, accountQuery } = useCreditBalance();
  const paid = credits === "paid";
  // Billing says the offer is spent (bought, or a paid plan): nothing to pick.
  const done = paid || accountQuery.data?.starterOfferOpen === false;
  const checkout = useMutation({
    mutationFn: () =>
      createStarterOfferCheckout({
        data: {
          returnTo: `${window.location.pathname}?step=${ONBOARDING_STEPS.indexOf("credits")}`,
        },
      }),
    onSuccess: (url) => window.location.assign(url),
  });
  // Self-hosted apps have no billing, so there's nothing to pick.
  const hosted = isHostedClientAuthMode();
  const skipped = useRef(false);
  useEffect(() => {
    if (hosted || skipped.current) return;
    skipped.current = true;
    onNext();
  }, [hosted, onNext]);
  // Stripe just charged: show the balance with the new credits.
  useEffect(() => {
    if (paid)
      void queryClient.invalidateQueries({
        queryKey: billingAccountQueryOptions().queryKey,
      });
  }, [paid, queryClient]);
  if (!hosted) return null;

  const opening = checkout.isPending || checkout.isSuccess;
  const label = done
    ? "Continue"
    : opening
      ? "Opening Stripe…"
      : pick === "offer"
        ? `Pay ${OFFER_USD} and continue`
        : `Continue with ${FREE_USD} free`;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Pick your starting credits
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Credits pay for keyword research, backlinks, rank checks, site audits
          and AI visibility. Search Console data is always free.
        </p>
      </div>
      {done ? (
        <Alert>
          <AlertTitle>
            {paid
              ? `${OFFER_TOTAL_USD} of credits added`
              : "Your credits are ready"}
          </AlertTitle>
          <AlertDescription>
            {paid && `You paid ${OFFER_USD}. `}Your balance is{" "}
            {formatUsd(totalRemaining)}.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {credits === "canceled" && (
            <Alert>
              <AlertTitle>Payment canceled</AlertTitle>
              <AlertDescription>
                No charge was made. Pick an option to keep going.
              </AlertDescription>
            </Alert>
          )}
          {checkout.isError && (
            <Alert variant="destructive">
              <AlertTitle>Your card wasn’t charged</AlertTitle>
              <AlertDescription>
                {getStandardErrorMessage(checkout.error)}{" "}
                {getErrorCode(checkout.error) === "STARTER_OFFER_USED"
                  ? `Continue with ${FREE_USD} of free credits.`
                  : `Try again, or start with ${FREE_USD} of free credits.`}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col gap-3" role="radiogroup">
            {(["offer", "free"] as const).map((key) => {
              const option = OPTIONS[key];
              const on = pick === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={opening}
                  onClick={() => setPick(key)}
                  className={cn(
                    "w-full rounded-xl border p-4 text-left transition-colors",
                    on
                      ? "border-2 border-primary bg-muted"
                      : "border-border hover:bg-muted/50",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{option.title}</span>
                    <span className="font-semibold">{option.price}</span>
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {option.note}
                  </span>
                  {option.badge && (
                    <span className="mt-2 inline-block rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                      {option.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Card payments go through Stripe. The {OFFER_TOTAL_USD} offer is for
            new accounts, once.
          </p>
        </>
      )}
      <WizardFooter
        onBack={opening ? undefined : onBack}
        continueAction={
          <Button
            type="button"
            className="font-semibold"
            disabled={opening}
            onClick={() =>
              done || pick === "free" ? onNext() : checkout.mutate()
            }
          >
            {label} {!opening && <ArrowRight className="size-4" />}
          </Button>
        }
      />
    </div>
  );
}
