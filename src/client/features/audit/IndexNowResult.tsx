import { useMutation } from "@tanstack/react-query";
import { cn } from "cn";
import { Button } from "@/client/components/ui/button";
import { formatWhen } from "@/client/features/google-writes/useWriteGrant";
import type { submitIndexNowUrls } from "@/serverFunctions/indexnow";
import { PRODUCT_NAME } from "@/shared/branding";
import { INDEXNOW_MAX_HOSTS } from "@/shared/indexnow";

type SubmitResult = Awaited<ReturnType<typeof submitIndexNowUrls>>;
type HostResult = SubmitResult["hosts"][number];

export const plural = (count: number) =>
  `${count.toLocaleString()} page${count === 1 ? "" : "s"}`;

const LEFT_OUT_WORDS = {
  off_site: "not on this site",
  duplicate: "listed twice",
  sent_recently: "sent in the last 10 minutes",
  too_many_hosts: `only ${INDEXNOW_MAX_HOSTS} subdomains are sent per list; send this one separately`,
} as const;

/** Title, what happened, what to do next, and the panel's colour. */
function hostOutcome(result: HostResult, at: string, domain: string) {
  const sent = plural(result.urlCount);
  const retry = result.retryAt ? formatWhen(result.retryAt) : "later";
  switch (result.status) {
    case "received":
      return {
        tone: "border-success/60",
        title: `Received by IndexNow at ${at}`,
        body: `${sent} sent. Bing and the other IndexNow search engines decide when to visit, often within a day or two.`,
      };
    case "key_pending":
      return {
        tone: "border-info/60",
        title: `Received at ${at}, key still being checked`,
        body: `${sent} sent. IndexNow hasn’t finished checking your key file yet, which is normal the first time. Keep the file in place.`,
        next: "If the key file is missing when IndexNow checks it, these pages are dropped and you’ll see that here.",
      };
    case "key_rejected":
      return {
        tone: "border-destructive/60",
        title: "IndexNow didn’t accept your key file",
        body: "Nothing was sent. IndexNow opened your key file and it didn’t match, or the file is gone.",
        next: "Check the key file, then send again.",
        fixKey: true,
      };
    case "wrong_host":
      return {
        tone: "border-destructive/60",
        title: "IndexNow said these pages aren’t on your site",
        body: "Nothing was sent. IndexNow only takes pages on the site that holds the key file.",
        next: `This usually means the key file is on ${domain} but the pages are on www.${domain}, or the other way round. Check the key file on both.`,
        fixKey: true,
      };
    case "rate_limited":
      return {
        tone: "border-warning/60",
        title: `IndexNow asked ${PRODUCT_NAME} to slow down`,
        body: "Nothing was sent. The search engines got too many lists from this site in a short time.",
        next: `Send opens again at ${retry}, the time IndexNow gave. ${PRODUCT_NAME} won’t send before then.`,
      };
    case "unreachable":
      return {
        tone: "border-warning/60",
        title: "IndexNow didn’t answer",
        body: `Nothing was sent. ${PRODUCT_NAME} tried again and still got no answer.`,
        next: "This is on IndexNow’s side. Try again later.",
      };
    case "bad_request":
      return {
        tone: "border-destructive/60",
        title: "IndexNow refused the request",
        body: `Nothing was sent. ${result.message}`,
      };
    case "not_sent":
      return {
        tone: "border-border",
        title: "Not sent",
        body: result.message,
      };
  }
}

/** What IndexNow answered for each host, and what was left out. */
export function IndexNowResult({
  result,
  domain,
  checkKeyFile,
  onDone,
}: {
  result: { at: string; data: SubmitResult };
  domain: string;
  checkKeyFile: () => Promise<boolean>;
  onDone: () => void;
}) {
  const recheck = useMutation({ mutationFn: checkKeyFile });
  return (
    <div className="flex flex-col gap-3">
      {result.data.hosts.map((host) => {
        const outcome = hostOutcome(host, result.at, domain);
        return (
          <div
            key={host.host}
            role="status"
            className={cn(
              "flex flex-col gap-2.5 rounded-lg border p-4",
              outcome.tone,
            )}
          >
            <strong className="font-medium">{outcome.title}</strong>
            {result.data.hosts.length > 1 ? (
              <p className="text-sm text-muted-foreground">{host.host}</p>
            ) : null}
            <p className="max-w-3xl text-foreground/80">{outcome.body}</p>
            {outcome.next ? (
              <p className="text-sm text-muted-foreground">{outcome.next}</p>
            ) : null}
            {outcome.fixKey ? (
              <div>
                <Button
                  variant="outline"
                  pending={recheck.isPending}
                  onClick={() => recheck.mutate()}
                >
                  Check key file
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}
      {result.data.leftOut.length > 0 ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <strong className="font-medium">
            {plural(result.data.leftOut.length)} left out
          </strong>
          <ul className="flex flex-col gap-1 text-muted-foreground">
            {result.data.leftOut.map((item) => (
              <li key={`${item.url} ${item.reason}`} className="wrap-anywhere">
                {item.url}: {LEFT_OUT_WORDS[item.reason]}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <Button variant="outline" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
