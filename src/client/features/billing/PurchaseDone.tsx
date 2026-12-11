import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  BASE_PLAN_OFFER,
  SAM_ADDON_OFFER,
} from "@/client/features/billing/plan-offers";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { useSamPanel } from "@/client/features/sam/SamPanel";
import { SAM_CARD_PARAM } from "@/client/features/sam/samReturn";
import { BILLING_ROUTE, PLAN_TOP_UP_DISCOUNT_RANGE } from "@/shared/billing";

type Perk = { title: string; text: string; action?: ReactNode };

/**
 * Shown once after Stripe or Autumn sends the buyer back with `?bought=`
 * (plan or sam): what they just got and how to use it. Onboarding's $5
 * starting credits say so on their own step.
 */
export function PurchaseDone({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const panel = useSamPanel();
  const bought = useLocation({
    select: ({ searchStr }) => new URLSearchParams(searchStr).get("bought"),
  });
  // Bought from a card's Analyze with SAM: that card opens its analysis
  // instead of this dialog (useAnalyzeWithSam).
  const forCard = useLocation({
    select: ({ searchStr }) =>
      new URLSearchParams(searchStr).has(SAM_CARD_PARAM),
  });
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (bought !== "plan" && bought !== "sam") return;
    if (!(bought === "sam" && forCard)) setShown(bought);
    // The balance and SAM's status changed with the purchase.
    void queryClient.invalidateQueries({
      queryKey: billingAccountQueryOptions().queryKey,
    });
    // Off the address, so a reload or a shared link doesn't show it again.
    // The router's location: window's lags a replace by a microtask.
    const url = new URL(router.history.location.href, window.location.origin);
    url.searchParams.delete("bought");
    router.history.replace(url.pathname + url.search + url.hash);
  }, [bought, forCard, queryClient, router]);
  const close = () => setShown(null);

  const link = (to: string, label: string) => (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      render={<Link to={to} onClick={close} />}
    >
      {label}
    </Button>
  );
  const samButton = (label: string, open: () => void) => (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        close();
        open();
      }}
    >
      {label}
    </Button>
  );

  const plan = {
    title: "You’re on the Plan",
    line: `$${BASE_PLAN_OFFER.monthlyCreditsUsd} of credits are in your balance now, and you get $${BASE_PLAN_OFFER.monthlyCreditsUsd} more every month.`,
    small: `You pay $${BASE_PLAN_OFFER.priceUsd} a month. Manage your Plan in Billing.`,
    main: "Got it",
    perks: [
      {
        title: "Add every website you work on",
        text: "Projects are unlimited now, one for each site.",
        action: link("/projects", "Add a project"),
      },
      {
        title: "Bring your team",
        text: "Invite as many teammates as you need.",
        action: link("/settings/organization", "Invite a teammate"),
      },
      {
        title: "Pay less for extra credits",
        text: `Credit packs are ${PLAN_TOP_UP_DISCOUNT_RANGE} off for Plan members.`,
        action: link(BILLING_ROUTE, "See credit packs"),
      },
      ...(panel && panel.hasSam === false
        ? [
            {
              title: "Get answers, not just charts",
              text: "Add SAM to have your data explained and your next steps listed.",
              action: samButton("About SAM", panel.showPitch),
            },
          ]
        : []),
    ] satisfies Perk[],
  };
  const sam = {
    title: "SAM is on",
    line: `$${SAM_ADDON_OFFER.monthlyCreditsUsd} of SAM credits are ready, and you get $${SAM_ADDON_OFFER.monthlyCreditsUsd} more every month.`,
    small: `You pay $${SAM_ADDON_OFFER.priceUsd} a month. Manage SAM in Billing.`,
    main: "Try SAM",
    perks: [
      {
        title: "Analyze any card",
        text: "Look for Analyze with SAM on your dashboard, rankings, backlinks, Search Console and site audits.",
      },
      {
        title: "Ask follow-up questions",
        text: "Open SAM beside any page and keep the conversation going.",
        action:
          panel && projectId
            ? samButton("Open SAM chat", panel.openChat)
            : undefined,
      },
      {
        title: "SAM asks before it spends",
        text: "Before research that uses usage credits, SAM tells you the cost and waits for your OK.",
      },
      {
        title: "Better answers with more context",
        text: "SAM uses your business details and goals. Keep them up to date in Context.",
        action: projectId
          ? link(`/p/${projectId}/context`, "Open Context")
          : undefined,
      },
    ] satisfies Perk[],
  };
  const done = shown === "sam" ? sam : plan;

  return (
    <Dialog open={shown !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="gap-5 p-6 sm:max-w-2xl sm:p-8">
        <div className="flex items-start gap-3.5 pr-6">
          <CircleCheck
            aria-hidden
            className="size-9 shrink-0 text-emerald-400"
          />
          <div>
            <DialogTitle className="text-2xl font-medium tracking-tight">
              {done.title}
            </DialogTitle>
            <DialogDescription className="mt-1 text-[15px]">
              {done.line}
            </DialogDescription>
          </div>
        </div>
        <div>
          <p className="mb-2.5 text-xs font-medium tracking-wide text-muted-foreground">
            WHAT YOU CAN DO NOW
          </p>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {done.perks.map((perk: Perk) => (
              <li
                key={perk.title}
                className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5"
              >
                <span className="min-w-0 flex-[1_1_15rem]">
                  <strong className="block font-medium">{perk.title}</strong>
                  <span className="mt-0.5 block text-muted-foreground">
                    {perk.text}
                  </span>
                </span>
                {perk.action}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex-[1_1_16rem] text-xs text-muted-foreground">
            {done.small}
          </p>
          <Button
            size="lg"
            onClick={() => {
              close();
              if (shown === "sam" && panel && projectId) panel.openChat();
            }}
          >
            {done.main}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
