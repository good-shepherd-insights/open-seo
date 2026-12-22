import type { ReactNode } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { useAnalyzeWithSam } from "@/client/features/sam/SamInsight";
import {
  SamFinding,
  type SamFindingProp,
} from "@/client/features/sam/SamFinding";

/**
 * Card with a header row above its body: dashboard and connection cards.
 * It fills its grid cell, and the body grows so content marked `mt-auto`
 * (such as action rows) sits at the bottom of equal-height cards.
 */
export function CardShell({
  title,
  icon,
  titleInfo,
  action,
  meta,
  sam,
  finding,
  children,
}: {
  title: string;
  icon?: ReactNode;
  titleInfo?: ReactNode;
  action?: ReactNode;
  /** One line under the title: what the data is for, and when it was saved. */
  meta?: ReactNode;
  /** Shows SAM's tray on this card, under this name. */
  sam?: string;
  /** SAM's one line for this card, from its saved data; needs `sam`. Without it the tray is quiet. */
  finding?: SamFindingProp;
  children: ReactNode;
}) {
  // A card without `sam` still calls the hook and simply shows neither part.
  const analyze = useAnalyzeWithSam(sam ?? "");
  // SAM sits in the card's tray, quiet when there is no finding. No button
  // from the hook means no project, or SAM's answer has taken the tray's place.
  const tray = sam && analyze.button ? sam : null;
  return (
    <Card size="lg" className="h-full">
      {/* The action column may shrink and wrap, so a long status pill on a
          phone never runs over the title. */}
      <CardHeader className="has-data-[slot=card-action]:grid-cols-[minmax(min(100%,10rem),1fr)_minmax(0,auto)]">
        <CardTitle className="flex min-h-8 min-w-[min(100%,10rem)] flex-wrap items-center gap-x-2 gap-y-1">
          {icon ? <span className="shrink-0">{icon}</span> : null}
          <h2 className="leading-tight">{title}</h2>
          {titleInfo}
        </CardTitle>
        {meta ? (
          <CardDescription className="min-w-0 truncate">{meta}</CardDescription>
        ) : null}
        {action ? (
          <CardAction className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 self-center">
            {action}
          </CardAction>
        ) : null}
      </CardHeader>
      {tray || (sam && analyze.insight) ? (
        <div className="flex flex-col gap-3 px-(--card-spacing)">
          {tray ? (
            <SamFinding
              card={tray}
              finding={finding}
              onAsk={(question) => analyze.ask(tray, question)}
            />
          ) : null}
          {sam ? analyze.insight : null}
        </div>
      ) : null}
      <CardContent className="flex flex-1 flex-col">{children}</CardContent>
    </Card>
  );
}
