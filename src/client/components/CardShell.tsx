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
      <CardHeader>
        <CardTitle className="flex flex-wrap items-start gap-x-2 gap-y-1">
          {/* Icon and title stay together; the icon centres on the first line. */}
          <span className="flex min-w-0 items-start gap-2">
            {icon ? (
              <span className="flex h-6 shrink-0 items-center">{icon}</span>
            ) : null}
            <h2 className="min-w-0">{title}</h2>
          </span>
          {titleInfo}
        </CardTitle>
        {meta ? (
          <CardDescription className="[overflow-wrap:anywhere]">
            {meta}
          </CardDescription>
        ) : null}
        {action ? <CardAction>{action}</CardAction> : null}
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
