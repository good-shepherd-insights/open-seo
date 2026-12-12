import { cn } from "cn";
import type { OverviewCardId } from "@/types/schemas/dashboard";
import { SETUP_CARDS } from "./setupSteps";

/** One segment per dashboard card, filled when the card has data. */
export function SetupBar({
  ready,
}: {
  ready: Record<OverviewCardId, boolean>;
}) {
  const count = SETUP_CARDS.filter((card) => ready[card.id]).length;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={SETUP_CARDS.length}
      aria-valuenow={count}
      aria-label="Dashboard cards ready"
      className="flex gap-1"
    >
      {SETUP_CARDS.map((card) => (
        <span
          key={card.id}
          title={ready[card.id] ? `${card.label} (ready)` : card.label}
          className={cn(
            "h-2 flex-1 rounded-[4px]",
            ready[card.id] ? "bg-primary" : "bg-border",
          )}
        />
      ))}
    </div>
  );
}
