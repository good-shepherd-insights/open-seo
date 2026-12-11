import {
  BarChart3,
  CircleCheck,
  MessageSquare,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { ErrorState } from "@/client/components/ErrorState";
import { Button } from "@/client/components/ui/button";
import { SAM_ADDON_OFFER } from "@/client/features/billing/plan-offers";
import { useSamAddonCheckout } from "@/client/features/billing/SamAddonCard";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { samCardReturnPath } from "@/client/features/sam/samReturn";

const PERKS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: BarChart3,
    title: "Analyze any card or page",
    text: "Rankings, backlinks, Search Console, site audits and keyword research, each explained in a few lines.",
  },
  {
    icon: UserRound,
    title: "Knows your business",
    text: "SAM uses your business details, goals and competitors, so its advice fits your site.",
  },
  {
    icon: CircleCheck,
    title: "Does the work, with your OK",
    text: "SAM can research keywords, check rankings and save keywords for you. It asks before anything that uses credits.",
  },
  {
    icon: MessageSquare,
    title: "Ask follow-up questions",
    text: "Open SAM beside any page and keep the conversation going about the whole project.",
  },
];

/**
 * What SAM does and what it costs, for an organization without the add-on:
 * the SAM page shows it, and so does Analyze with SAM. `onClose` adds Not now.
 * `card`, from Analyze with SAM, brings the buyer back to that card.
 */
export function SamPitch({
  card,
  onClose,
}: {
  card?: string;
  onClose?: () => void;
}) {
  const canManage = useCanManageBilling();
  const checkout = useSamAddonCheckout();
  return (
    <section
      aria-labelledby="sam-pitch-title"
      className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-9"
    >
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-wide text-primary">
          SAM ADD-ON
        </p>
        <h2
          id="sam-pitch-title"
          className="text-2xl font-medium tracking-tight sm:text-3xl"
        >
          SAM reads your project and tells you what to do next
        </h2>
        <p className="max-w-2xl text-muted-foreground">
          Click Analyze with SAM on any card. SAM reads that data and your
          business details, then tells you in plain words what matters and what
          to do about it.
        </p>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2">
        {PERKS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3.5">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"
            >
              <Icon className="size-4.5" />
            </span>
            <span className="min-w-0">
              <strong className="block font-medium">{title}</strong>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {text}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
        <div>
          <p className="text-2xl font-medium">
            ${SAM_ADDON_OFFER.priceUsd}
            <span className="text-base font-normal text-muted-foreground">
              {" "}
              / month
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            Includes ${SAM_ADDON_OFFER.monthlyCreditsUsd} of SAM credits every
            month. Cancel anytime in Billing.
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2.5">
            {onClose ? (
              <Button variant="outline" size="lg" onClick={onClose}>
                Not now
              </Button>
            ) : null}
            <Button
              size="lg"
              pending={checkout.isPending}
              disabled={checkout.isPending}
              onClick={() =>
                checkout.mutate(card ? samCardReturnPath(card) : undefined)
              }
            >
              Add SAM for ${SAM_ADDON_OFFER.priceUsd}/month
            </Button>
          </div>
        ) : (
          <p role="status">Ask an owner of your organization to add SAM.</p>
        )}
      </div>
      {checkout.isError ? (
        <ErrorState
          variant="inline"
          message={getStandardErrorMessage(
            checkout.error,
            "We couldn't open Stripe. Please try again.",
          )}
        />
      ) : null}
      <p className="text-xs text-muted-foreground">
        SAM credits are separate from your usage credits. SAM asks before
        running research that uses usage credits.
      </p>
    </section>
  );
}
