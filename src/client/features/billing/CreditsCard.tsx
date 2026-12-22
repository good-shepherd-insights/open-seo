import type { ReactNode } from "react";
import { CircleAlert, TriangleAlert } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { formatUsdCents } from "@/shared/billing";

/** What is left to spend: the total, then a bar of the monthly credits and
 *  the top-up credits. `children` (buying more) sits under it. */
export function CreditsCard({ children }: { children?: ReactNode }) {
  const {
    accountQuery,
    isFreePlan,
    monthlyRemaining,
    topUpRemaining,
    totalRemaining,
    isOutOfCredits,
    isLowCredits,
    refillDate,
  } = useCreditBalance();
  const monthlyCreditsUsd = accountQuery.data?.monthlyCreditsUsd ?? 0;
  // Credits carried over from an upgrade can top the allowance.
  const barUsd = Math.max(monthlyCreditsUsd, monthlyRemaining) + topUpRemaining;
  const share = (usd: number) => `${barUsd > 0 ? (usd / barUsd) * 100 : 0}%`;

  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle>
          <h2>Credits left</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-4xl font-bold tracking-[-0.02em] tabular-nums sm:text-5xl">
          {formatUsdCents(totalRemaining)}
        </p>
        {isOutOfCredits ? (
          <p className="flex gap-1.5 text-destructive">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {isFreePlan
              ? "You’ve used your Starter credits. Buy more below or upgrade your plan to keep going."
              : `You’ve used this month’s credits. Buy more below to keep going${
                  refillDate
                    ? `, or wait for them to refill on ${refillDate}`
                    : ""
                }.`}
          </p>
        ) : isLowCredits ? (
          <p className="flex gap-1.5 text-warning">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              You&rsquo;re running low on credits.{" "}
              {isFreePlan
                ? "Buy more credits below or upgrade your plan."
                : "Buy more credits below."}
            </span>
          </p>
        ) : null}

        <div
          aria-hidden
          className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-foreground/10"
        >
          <div
            className="bg-foreground"
            style={{ width: share(monthlyRemaining) }}
          />
          <div
            className="bg-(--trend-bar)"
            style={{ width: share(topUpRemaining) }}
          />
        </div>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <Balance
            swatch="bg-foreground"
            label={isFreePlan ? "Starter credits" : "Monthly credits"}
            note={
              isFreePlan
                ? "Don’t refill"
                : refillDate
                  ? `Refills ${refillDate}`
                  : null
            }
          >
            {formatUsdCents(monthlyRemaining)}
            {monthlyCreditsUsd > 0
              ? ` of ${formatUsdCents(monthlyCreditsUsd)}`
              : ""}
          </Balance>
          <Balance
            swatch="bg-(--trend-bar)"
            label="Top-up credits"
            note={`Used after ${isFreePlan ? "Starter" : "monthly"} credits. Never expire.`}
          >
            {formatUsdCents(topUpRemaining)}
          </Balance>
        </div>
        {children ? (
          <div className="space-y-3 border-t border-border pt-5">
            {children}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Balance({
  swatch,
  label,
  note,
  children,
}: {
  swatch: string;
  label: string;
  note: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="flex items-center gap-2">
        <span aria-hidden className={`size-2.5 rounded-sm ${swatch}`} />
        {label}
      </p>
      <p className="font-semibold tabular-nums">{children}</p>
      {note ? <p className="text-muted-foreground">{note}</p> : null}
    </div>
  );
}
