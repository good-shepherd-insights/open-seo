import { SavedStamp } from "@/client/components/SavedResult";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { Info, TriangleAlert } from "lucide-react";
import { Alert, AlertTitle } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Card } from "@/client/components/ui/card";
import { STACK } from "@/client/components/table/stacked";
import { cn } from "cn";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { DomainLevelBadge } from "@/client/features/ai-search/components/DomainLevelBadge";
import { BrandLookupMentionTrendCard } from "@/client/features/ai-search/components/BrandLookupMentionTrendCard";
import { BrandLookupShareOfVoice } from "@/client/features/ai-search/components/BrandLookupShareOfVoice";
import { CitationTabsCard } from "@/client/features/ai-search/components/BrandLookupCitationsCard";
import {
  formatCount,
  formatPlatformLabel,
  PLATFORM_DOT_CLASS,
} from "@/client/features/ai-search/platformLabels";
import type { BrandLookupResult } from "@/types/schemas/ai-search";
import { RESEARCH_SCOPE_LABELS } from "@/shared/researchScope";

type Props = {
  result: BrandLookupResult;
  projectId: string;
};

const DOMAIN_LEVEL_TIP =
  "AI search providers report mentions per domain, not per page. This number covers the whole domain — the cited pages below are limited to your scope.";

export function BrandLookupResults({ result, projectId }: Props) {
  if (!result.hasData) {
    const erroredPlatforms = result.perPlatform.filter(
      (p) => p.status === "error",
    );
    const allPlatformsErrored =
      erroredPlatforms.length === result.perPlatform.length &&
      result.perPlatform.length > 0;

    if (allPlatformsErrored) {
      return (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertTitle className="font-normal">
            AI mention data is temporarily unavailable for{" "}
            <strong>{result.resolvedTarget}</strong>. Please try again shortly.
          </AlertTitle>
        </Alert>
      );
    }
    return (
      <div className="space-y-3">
        <Alert variant="info">
          <Info aria-hidden />
          <AlertTitle className="font-normal">
            No AI mentions found for <strong>{result.resolvedTarget}</strong>.
          </AlertTitle>
        </Alert>
        {erroredPlatforms.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Note:{" "}
            {erroredPlatforms
              .map((p) => formatPlatformLabel(p.platform))
              .join(" and ")}{" "}
            {erroredPlatforms.length === 1 ? "was" : "were"} unavailable — some
            mentions may be missing.
          </p>
        ) : null}
      </div>
    );
  }

  const hasTrendData = result.monthlyVolume.length > 0;
  const sov = result.shareOfVoice;

  return (
    <Card className="gap-0 py-0">
      <BrandHeader result={result} />

      {/* One shared grid so the panels align by construction: stats left,
          trend right, Share of Voice flowing into the next free half-width
          cell — whichever of trend/SoV is absent, the rest stay
          column-aligned. A lone stats panel keeps full width instead of half a
          grid. */}
      <div
        className={
          hasTrendData || sov
            ? // grid-cols-1 is minmax(0, 1fr): an auto column grew past the card on phones.
              "grid grid-cols-1 gap-3 px-4 pb-4 lg:grid-cols-2"
            : "px-4 pb-4"
        }
      >
        <StatsCard result={result} />
        {hasTrendData ? <MentionTrendCard result={result} /> : null}
        {sov ? (
          <BrandLookupShareOfVoice
            shareOfVoice={sov}
            isDomainLevel={result.aggregatesAreDomainLevel}
          />
        ) : null}
      </div>

      <div className="px-4 pb-4">
        <CitationTabsCard result={result} projectId={projectId} />
      </div>
    </Card>
  );
}

function BrandHeader({ result }: { result: BrandLookupResult }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold wrap-anywhere">
          {result.resolvedTarget}
        </h2>
        {result.scope ? (
          <Badge variant="outline">{RESEARCH_SCOPE_LABELS[result.scope]}</Badge>
        ) : (
          <Badge variant="secondary">
            {result.detectedTargetType === "keyword" ? "Keyword" : "Domain"}
          </Badge>
        )}
      </div>
      <span className="ml-auto">
        <SavedStamp savedAt={result.fetchedAt} queryKeys={[["brand-lookup"]]} />
      </span>
    </section>
  );
}

function StatsCard({ result }: { result: BrandLookupResult }) {
  return (
    <div className="w-full rounded-lg border border-border p-3">
      {result.aggregatesAreDomainLevel && (
        <div className="mb-2">
          <DomainLevelBadge tooltip={DOMAIN_LEVEL_TIP} />
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Platform</TableHead>
            <TableHead className={`${STACK.sm.column} text-right`}>
              {MENTIONS_LABEL}
            </TableHead>
            <TableHead className={`${STACK.sm.column} text-right`}>
              {VOLUME_LABEL}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className="font-medium">
            <TableCell>
              Total
              <StackedCounts
                mentions={result.totalMentions}
                volume={result.totalAiSearchVolume}
              />
            </TableCell>
            <TableCell className={`${STACK.sm.column} text-right tabular-nums`}>
              {formatCount(result.totalMentions)}
            </TableCell>
            <TableCell className={`${STACK.sm.column} text-right tabular-nums`}>
              {formatCount(result.totalAiSearchVolume)}
            </TableCell>
          </TableRow>
          {result.perPlatform.map((row) => (
            <TableRow key={row.platform}>
              <TableCell>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`size-1.5 rounded-full ${PLATFORM_DOT_CLASS[row.platform]}`}
                  />
                  {formatPlatformLabel(row.platform)}
                  {row.platform === "chat_gpt" && (
                    <InfoTooltip text="ChatGPT data covers US English only." />
                  )}
                  {row.status === "error" && (
                    <Badge variant="destructive" size="sm">
                      Unavailable
                    </Badge>
                  )}
                </span>
                <StackedCounts
                  mentions={row.status === "error" ? null : row.mentions}
                  volume={row.status === "error" ? null : row.aiSearchVolume}
                />
              </TableCell>
              <TableCell
                className={`${STACK.sm.column} text-right tabular-nums`}
              >
                {formatCount(row.status === "error" ? null : row.mentions)}
              </TableCell>
              <TableCell
                className={`${STACK.sm.column} text-right tabular-nums`}
              >
                {formatCount(
                  row.status === "error" ? null : row.aiSearchVolume,
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// Each count's label with its tooltip, defined once for the header and the phone list.
const MENTIONS_LABEL = (
  <span className="inline-flex items-center gap-1">
    Mentions
    <InfoTooltip text="AI answers that mention your brand or cite your website." />
  </span>
);
const VOLUME_LABEL = (
  <span className="inline-flex items-center gap-1">
    AI search volume
    <InfoTooltip text="Estimated monthly searches for prompts where your brand appears in AI answers." />
  </span>
);

// Phones: the three columns don't fit at 360, so the counts stack under the platform.
function StackedCounts({
  mentions,
  volume,
}: {
  mentions: number | null;
  volume: number | null;
}) {
  return (
    // Labels size to their text and stay on one line, so the info button sits right after "AI search volume".
    <dl className={cn(STACK.sm.list, "grid-cols-[auto_1fr] whitespace-nowrap")}>
      <dt>{MENTIONS_LABEL}</dt>
      <dd className="tabular-nums">{formatCount(mentions)}</dd>
      <dt>{VOLUME_LABEL}</dt>
      <dd className="tabular-nums">{formatCount(volume)}</dd>
    </dl>
  );
}

function MentionTrendCard({ result }: { result: BrandLookupResult }) {
  return (
    <div className="rounded-lg border border-border">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="text-sm font-medium">Mention trend (last 12 months)</h3>
        {result.aggregatesAreDomainLevel ? (
          <DomainLevelBadge tooltip={DOMAIN_LEVEL_TIP} />
        ) : null}
      </div>
      <div className="p-4">
        <BrandLookupMentionTrendCard result={result} />
      </div>
    </div>
  );
}

function InfoTooltip({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={150}
        aria-label="More info"
        className="inline-flex rounded-sm text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <Info className="size-3" />
      </TooltipTrigger>
      <TooltipContent className="normal-case tracking-normal font-normal">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
