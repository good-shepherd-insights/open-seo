import { useAnalyzeWithSam } from "@/client/features/sam/SamInsight";
import type { ReactNode } from "react";
import type { KeywordResearchRow } from "@/types/keywords";
import { Card, CardContent } from "@/client/components/ui/card";
import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { formatUsdCents } from "@/shared/billing";
import { formatNumber, lastTwelveMonths, MONTH_SHORT_LABELS } from "../utils";
import { AreaTrendChart } from "./DisplayPrimitives";
import { IntentBadge } from "./IntentBadge";
export { SerpAnalysisCard } from "./SerpAnalysisCard";

export type { SortDir, SortField } from "./DisplayPrimitives";

function formatTrendRange(trend: KeywordResearchRow["trend"]): string {
  const last12 = lastTwelveMonths(trend);
  if (last12.length === 0) return "Last 12 available months";

  const [startLabel, endLabel] = [last12[0], last12[last12.length - 1]].map(
    (m) => `${MONTH_SHORT_LABELS[m.month - 1] ?? `M${m.month}`} ${m.year}`,
  );
  return startLabel === endLabel ? startLabel : `${startLabel} - ${endLabel}`;
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex h-6 items-center text-lg font-semibold tabular-nums">
        {children}
      </dd>
    </div>
  );
}

/** The metrics and search trend of the keyword selected in the table. */
export function KeywordOverviewCard({
  keyword,
}: {
  keyword: KeywordResearchRow;
}) {
  const analyze = useAnalyzeWithSam(`Keyword: ${keyword.keyword}`);
  return (
    <Card size="sm" className="shrink-0">
      <CardContent className="space-y-3">
        {/* The badge and button sit in boxes one line tall, so they stay level with the first line when the keyword wraps; on phones Ask about this takes its own row. */}
        <div className="flex items-start gap-2 max-md:flex-wrap">
          <h2 className="min-w-0 font-semibold wrap-anywhere">
            {keyword.keyword}
          </h2>
          <span className="flex h-lh shrink-0 items-center">
            <IntentBadge intent={keyword.intent} />
          </span>
          {analyze.button ? (
            <span className="ml-auto flex shrink-0 items-center max-md:basis-full md:h-lh">
              {analyze.button}
            </span>
          ) : null}
        </div>
        {analyze.insight}
        <dl className="flex flex-wrap justify-between gap-x-4 gap-y-2 max-md:grid max-md:grid-cols-2">
          <Stat label="Volume">{formatNumber(keyword.searchVolume)}</Stat>
          <Stat label="Difficulty">
            <ScoreBadge value={keyword.keywordDifficulty} />
          </Stat>
          <Stat label="CPC">
            {keyword.cpc == null ? "-" : formatUsdCents(keyword.cpc)}
          </Stat>
          <Stat label="Competition">
            {keyword.competition == null ? "-" : keyword.competition.toFixed(2)}
          </Stat>
        </dl>
        {keyword.trend.length > 0 ? (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Search trends, {formatTrendRange(keyword.trend)}
            </p>
            <AreaTrendChart trend={keyword.trend} className="h-[120px]" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
