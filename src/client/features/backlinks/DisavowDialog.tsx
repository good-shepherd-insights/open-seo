import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, ShieldOff, X } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { useHasSam } from "@/client/features/sam/useHasSam";
import { downloadFile } from "@/client/lib/download";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  DISAVOW_CHECK_NOTE,
  DISAVOW_LINKS_TOOL_URL,
  buildDisavowFile,
} from "@/shared/disavow";
import type { ResearchScope } from "@/shared/researchScope";
import {
  buildDisavowDomains,
  estimateDisavowFile,
} from "@/serverFunctions/disavow";
import { DEFAULT_BACKLINKS_SPAM_THRESHOLD } from "@/types/schemas/backlinks";

type DisavowButtonProps = {
  projectId: string;
  /** The searched target and scope, as the overview was fetched with. */
  target: string;
  scope: ResearchScope;
  displayTarget: string;
  /** The overview's referring-domains total; bounds the cost estimate. */
  referringDomains: number | null;
};

/**
 * SAM add-on only: fetches every spam-flagged referring domain of the target
 * after one approval of the estimated cost, then builds a disavow file.
 */
export function DisavowButton(props: DisavowButtonProps) {
  const hasSam = useHasSam();
  const [open, setOpen] = useState(false);
  // Referring domains have no breakdown for a subfolder.
  if (hasSam !== true || props.scope === "subfolder") return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <ShieldOff />
        Disavow file
      </Button>
      {open ? (
        <DisavowDialog {...props} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function DisavowDialog({
  projectId,
  target,
  scope,
  displayTarget,
  referringDomains,
  onClose,
}: DisavowButtonProps & { onClose: () => void }) {
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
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
  const domains = (result?.domains ?? []).filter(
    (domain) => !removed.has(domain),
  );
  const download = () =>
    downloadFile(
      buildDisavowFile(domains, [
        `Disavow file for ${displayTarget}`,
        `Referring domains with a spam score of ${DEFAULT_BACKLINKS_SPAM_THRESHOLD} or higher`,
      ]),
      "disavow.txt",
      "text/plain",
    );

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !build.isPending) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Build a disavow file</DialogTitle>
          <DialogDescription>
            Every referring domain of {displayTarget} with a spam score of{" "}
            {DEFAULT_BACKLINKS_SPAM_THRESHOLD} or higher. Remove any you want to
            keep.
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-lg bg-muted px-3 py-2 text-[13px]">
          {DISAVOW_CHECK_NOTE}
        </p>
        {result ? (
          <>
            {result.capped ? (
              <p className="text-[13px] text-muted-foreground">
                Stopped at {result.pagesFetched} pages; more flagged domains
                exist
                {result.totalCount != null
                  ? ` (${result.totalCount} in all)`
                  : ""}
                .
              </p>
            ) : null}
            {domains.length === 0 ? (
              <p className="text-muted-foreground">
                {result.domains.length > 0
                  ? "Every flagged domain has been removed."
                  : "No referring domains are flagged as spam."}
              </p>
            ) : (
              <ul
                aria-label="Domains to disavow"
                className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border"
              >
                {domains.map((domain) => (
                  <li
                    key={domain}
                    className="flex items-center justify-between gap-2 py-1 pr-1 pl-3"
                  >
                    <span className="break-all">{domain}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${domain}`}
                      onClick={() =>
                        setRemoved((prev) => new Set(prev).add(domain))
                      }
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <EstimateText
            estimate={estimate.data}
            isPending={estimate.isPending}
            error={estimate.error ?? build.error}
          />
        )}
        <DialogFooter>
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
            <ExternalLink />
            Google Disavow Links tool
          </Button>
          {result ? (
            <Button disabled={domains.length === 0} onClick={download}>
              <Download />
              Download disavow.txt
            </Button>
          ) : (
            <Button
              disabled={!estimate.data}
              pending={build.isPending}
              onClick={() => build.mutate()}
            >
              Approve and fetch
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
        ? `This will use about ${estimate.minCredits} credits.`
        : `This will use about ${estimate.minCredits} to ${estimate.maxCredits} credits: ${estimate.creditsPerPage} for each ${estimate.pageSize.toLocaleString("en-US")} flagged domains, and the count is only known once fetched.`}{" "}
      Results fetched in the last 6 hours are free.
    </p>
  );
}
