import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { QueryError } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { CardTable } from "@/client/features/dashboard/cardParts";
import { STACK } from "@/client/components/table/stacked";
import { formatWhen } from "@/client/features/google-writes/useWriteGrant";
import { getIndexNowHistory } from "@/serverFunctions/indexnow";
import { PRODUCT_NAME } from "@/shared/branding";
import type {
  IndexNowSource,
  IndexNowSubmissionState,
} from "@/shared/indexnow";

export const BING_INDEXNOW_URL = "https://www.bing.com/webmasters/indexnow";

const SOURCE_WORDS: Record<IndexNowSource, string> = {
  app: "You",
  sam: "SAM",
  api: `${PRODUCT_NAME} API`,
  mcp: "AI app",
};

function outcomeWords(
  outcome: IndexNowSubmissionState,
  retryAt: string | null,
): [string, "success" | "secondary" | "destructive" | "warning"] {
  switch (outcome) {
    case "received":
      return ["Received", "success"];
    case "key_pending":
      return ["Received, key still being checked", "secondary"];
    case "bad_request":
      return ["Not sent: IndexNow refused the request", "destructive"];
    case "key_rejected":
      return ["Not sent: key file not accepted", "destructive"];
    case "wrong_host":
      return ["Not sent: pages not on this site", "destructive"];
    case "rate_limited":
      return [
        `Not sent: too many sends, opens again at ${retryAt ? formatWhen(retryAt) : "a later time"}`,
        "warning",
      ];
    case "unreachable":
      return ["IndexNow didn’t answer", "warning"];
    case "sending":
      return ["Sending", "secondary"];
    case "interrupted":
      return ["Stopped before IndexNow answered", "warning"];
  }
}

/** Every list sent to IndexNow for this project, by anyone, newest first. */
export function IndexNowHistory({ projectId }: { projectId: string }) {
  const history = useQuery({
    queryKey: ["indexnow-history", projectId],
    queryFn: () => getIndexNowHistory({ data: { projectId } }),
  });
  const rows = history.data?.rows ?? [];
  const cell = "py-3 align-top";
  return (
    <>
      <h3 className="font-semibold">Your IndexNow submissions</h3>
      {history.isError ? (
        <QueryError
          error={history.error}
          fallback="Could not load your IndexNow submissions"
          onRetry={() => void history.refetch()}
        />
      ) : null}
      {rows.length > 0 ? (
        <>
          {/* Phones show only the first cell: drop its px-2 right padding so the stack reaches the content edge. */}
          <CardTable className="max-sm:[&_td:first-child]:pr-0">
            <TableHeader>
              <TableRow>
                <TableHead>Sent</TableHead>
                <TableHead className={cn(STACK.sm.column, "text-right")}>
                  Pages
                </TableHead>
                <TableHead className={STACK.sm.column}>Sent by</TableHead>
                <TableHead className={STACK.sm.column}>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const [label, tone] = outcomeWords(row.outcome, row.retryAt);
                const pages = row.urlCount.toLocaleString();
                const result = (
                  <Badge
                    variant={tone}
                    className="h-auto min-h-6 py-1 whitespace-normal"
                  >
                    {label}
                  </Badge>
                );
                return (
                  <TableRow key={row.id}>
                    <TableCell className={cell}>
                      {formatWhen(row.createdAt)}
                      {/* Phones: the values stack under the date instead of scrolling sideways. */}
                      <dl className={STACK.sm.list}>
                        <dt>Pages</dt>
                        <dd className="tabular-nums">{pages}</dd>
                        <dt>Sent by</dt>
                        <dd>{SOURCE_WORDS[row.source]}</dd>
                        <dt>Result</dt>
                        <dd>{result}</dd>
                      </dl>
                    </TableCell>
                    <TableCell
                      className={cn(
                        STACK.sm.column,
                        cell,
                        "text-right tabular-nums",
                      )}
                    >
                      {pages}
                    </TableCell>
                    <TableCell className={cn(STACK.sm.column, cell)}>
                      {SOURCE_WORDS[row.source]}
                    </TableCell>
                    <TableCell
                      className={cn(STACK.sm.column, cell, "whitespace-normal")}
                    >
                      {result}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </CardTable>
          <p className="text-sm text-muted-foreground">
            IndexNow only says whether it got the list. To see which pages Bing
            visited and added, open IndexNow in{" "}
            <SafeExternalLink
              url={BING_INDEXNOW_URL}
              label="Bing Webmaster Tools"
              className="inline-flex items-center gap-1 text-foreground underline underline-offset-2"
            />
          </p>
        </>
      ) : null}
      {history.isSuccess && rows.length === 0 ? (
        <div className="flex flex-col gap-1.5 border-t border-border pt-4">
          <strong className="font-medium">Nothing sent yet</strong>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Each list you, SAM or the {PRODUCT_NAME} API sends shows here with
            its result.
          </p>
        </div>
      ) : null}
    </>
  );
}
