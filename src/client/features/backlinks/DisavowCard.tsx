import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, ExternalLink } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card } from "@/client/components/ui/card";
import { Checkbox } from "@/client/components/ui/checkbox";
import {
  formatCompactDate,
  formatDecimal,
  formatNumber,
} from "@/client/features/backlinks/backlinksPageUtils";
import { useAnalyzeWithSam } from "@/client/features/sam/SamInsight";
import { downloadFile } from "@/client/lib/download";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { DISAVOW_LINKS_TOOL_URL, buildDisavowFile } from "@/shared/disavow";
import type { ResearchScope } from "@/shared/researchScope";
import {
  buildDisavowDomains,
  estimateDisavowFile,
} from "@/serverFunctions/disavow";
import { DEFAULT_BACKLINKS_SPAM_THRESHOLD } from "@/types/schemas/backlinks";

type DisavowCardProps = {
  projectId: string;
  /** The searched target and scope, as the overview was fetched with. */
  target: string;
  scope: ResearchScope;
  displayTarget: string;
  /** The overview's referring-domains total; bounds the cost estimate. */
  referringDomains: number | null;
};

/**
 * Builds a disavow file from every spam-flagged referring domain of the
 * target, fetched after one approval of the estimated cost. Open to every
 * user; SAM only adds its analysis through the card's Analyze button.
 */
export function DisavowCard({
  projectId,
  target,
  scope,
  displayTarget,
  referringDomains,
}: DisavowCardProps) {
  const analyze = useAnalyzeWithSam("Disavow file");
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const estimate = useQuery({
    queryKey: ["disavowEstimate", projectId, referringDomains],
    queryFn: () =>
      estimateDisavowFile({ data: { projectId, referringDomains } }),
  });
  const build = useMutation({
    meta: { errorToast: false },
    mutationFn: () =>
      buildDisavowDomains({ data: { projectId, target, scope } }),
  });

  const result = build.data;

  return (
    <Card
      role="region"
      aria-label="Disavow file"
      className="gap-0 px-5 pt-4 pb-5 text-[15px]"
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-auto">
          <h2 className="text-lg font-medium">Disavow file</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Referring domains with spam scores of{" "}
            {DEFAULT_BACKLINKS_SPAM_THRESHOLD} or higher are ticked. Untick any
            you want to keep.
          </p>
        </div>
        {analyze.button}
      </div>
      {analyze.insight}
      <p className="mt-3.5 border-y border-border py-3 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Note:</span> Check before
        you disavow. Google says most sites don&apos;t need to; use it for links
        you paid for or can&apos;t get removed.
      </p>
      {result ? (
        <DisavowResult
          result={result}
          displayTarget={displayTarget}
          excluded={excluded}
          onToggle={(domain, include) =>
            setExcluded((prev) => {
              const next = new Set(prev);
              if (include) next.delete(domain);
              else next.add(domain);
              return next;
            })
          }
        />
      ) : (
        <div className="mt-4.5 flex flex-wrap items-center gap-x-4 gap-y-3">
          <EstimateText
            estimate={estimate.data}
            isPending={estimate.isPending}
            error={estimate.error ?? build.error}
          />
          <Button
            disabled={!estimate.data}
            pending={build.isPending}
            onClick={() => build.mutate()}
          >
            Approve and fetch
          </Button>
        </div>
      )}
    </Card>
  );
}

type DisavowResultData = Awaited<ReturnType<typeof buildDisavowDomains>>;

function DisavowResult({
  result,
  displayTarget,
  excluded,
  onToggle,
}: {
  result: DisavowResultData;
  displayTarget: string;
  excluded: ReadonlySet<string>;
  onToggle: (domain: string, include: boolean) => void;
}) {
  const included = result.domains.filter((domain) => !excluded.has(domain));
  const fileText = buildDisavowFile(included, [
    `Disavow file for ${displayTarget}`,
    `Made on ${new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })}, reviewed by you`,
  ]);
  const fileName = `${displayTarget.replace(/[^a-z0-9.-]+/gi, "-")}-disavow.txt`;

  if (result.rows.length === 0) {
    return (
      <p className="mt-4.5 text-muted-foreground">
        No referring domains are flagged as spam.
      </p>
    );
  }

  return (
    <div className="mt-4.5 grid gap-7 md:grid-cols-2">
      <div className="min-w-0">
        <div className="max-h-[480px] overflow-y-auto">
          <table className="w-full">
            <thead className="text-[13px] text-muted-foreground">
              <tr>
                <th className="w-[34px] pb-2 text-left font-normal">
                  <span className="sr-only">Include</span>
                </th>
                <th className="pb-2 text-left font-normal">Domain</th>
                <th className="pb-2 pl-3.5 text-right font-normal">
                  Backlinks
                </th>
                <th className="pb-2 pl-3.5 text-right font-normal">Spam</th>
                <th className="pb-2 pl-3.5 text-right font-normal">
                  First Seen
                </th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.domain} className="border-t border-border">
                  <td className="py-2.5">
                    <Checkbox
                      aria-label={`Include ${row.domain}`}
                      checked={!excluded.has(row.domain)}
                      onCheckedChange={(checked) =>
                        onToggle(row.domain, checked)
                      }
                    />
                  </td>
                  <td className="py-2.5 break-all">
                    <SafeExternalLink
                      url={`https://${row.domain}`}
                      label={row.domain}
                      className="inline-flex items-center gap-1 break-all underline-offset-4 hover:underline"
                    />
                  </td>
                  <td className="py-2.5 pl-3.5 text-right tabular-nums">
                    {formatNumber(row.backlinks)}
                  </td>
                  <td className="py-2.5 pl-3.5 text-right tabular-nums">
                    <Badge variant="destructive">
                      {formatDecimal(row.spamScore)}
                    </Badge>
                  </td>
                  <td className="py-2.5 pl-3.5 text-right text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                    {formatCompactDate(row.firstSeen)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2.5 text-[13px] text-muted-foreground">
          {included.length} of {result.rows.length} domains in the file
        </p>
        {result.capped ? (
          <p className="mt-1 text-[13px] text-muted-foreground">
            Stopped at {result.pagesFetched} pages; more flagged domains exist
            {result.totalCount != null ? ` (${result.totalCount} in all)` : ""}.
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-3.5">
        <p className="text-[13px] text-muted-foreground">
          File preview · one domain per line
        </p>
        <pre
          role="region"
          aria-label="File preview"
          className="max-h-[480px] overflow-y-auto rounded-lg border border-border bg-background px-4 py-3.5 font-mono text-[13px] leading-[1.7] break-all whitespace-pre-wrap"
        >
          {fileText.split("\n").map((line, index) =>
            line.startsWith("#") ? (
              <span key={index} className="text-muted-foreground">
                {line}
                {"\n"}
              </span>
            ) : (
              `${line}${line ? "\n" : ""}`
            ),
          )}
        </pre>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            disabled={included.length === 0}
            onClick={() => downloadFile(fileText, fileName, "text/plain")}
          >
            <Download />
            Download {fileName}
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a
                href={DISAVOW_LINKS_TOOL_URL}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            Open Google&apos;s Disavow links tool
            <ExternalLink />
          </Button>
        </div>
        <p className="text-[13px] text-muted-foreground">
          In Google Search Console, pick your property, then upload this file.
        </p>
      </div>
    </div>
  );
}

function EstimateText({
  estimate,
  isPending,
  error,
}: {
  estimate: Awaited<ReturnType<typeof estimateDisavowFile>> | undefined;
  isPending: boolean;
  error: unknown;
}) {
  if (error) {
    return (
      <p className="text-destructive">
        {getStandardErrorMessage(error, "Could not build the disavow file.")}
      </p>
    );
  }
  if (isPending || !estimate) {
    return <p className="text-muted-foreground">Estimating the cost…</p>;
  }
  const exact = estimate.maxPages === 1;
  return (
    <p>
      {exact
        ? `Fetching them will use about ${estimate.minCredits} credits.`
        : `Fetching them will use about ${estimate.minCredits} to ${estimate.maxCredits} credits: ${estimate.creditsPerPage} for each ${estimate.pageSize.toLocaleString("en-US")} flagged domains, and the count is only known once fetched.`}{" "}
      Results fetched in the last 6 hours are free.
    </p>
  );
}
