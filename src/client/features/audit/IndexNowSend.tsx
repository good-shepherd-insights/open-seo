import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/client/components/ui/button";
import { Textarea } from "@/client/components/ui/textarea";
import { CheckRow } from "@/client/features/audit/IndexNowKeyFile";
import { IndexNowResult, plural } from "@/client/features/audit/IndexNowResult";
import { AttestationDialog } from "@/client/features/google-writes/AttestationDialog";
import { formatWhen } from "@/client/features/google-writes/useWriteGrant";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { submitIndexNowUrls } from "@/serverFunctions/indexnow";
import { PRODUCT_NAME } from "@/shared/branding";
import { INDEXNOW_ATTESTATION, INDEXNOW_MAX_URLS } from "@/shared/indexnow";

const MAX_URLS_TEXT = INDEXNOW_MAX_URLS.toLocaleString("en-US");

type SubmitResult = Awaited<ReturnType<typeof submitIndexNowUrls>>;

function splitUrls(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Splits the typed list into this site's pages and the rest. The server
 *  checks again and reports what it left out. */
function sortPages(text: string, domain: string) {
  const sites = [domain, `www.${domain}`];
  const onSite: string[] = [];
  const offSite: string[] = [];
  const lines = [...new Set(splitUrls(text))];
  for (const line of lines) {
    const url = URL.canParse(line) ? new URL(line) : null;
    const ours =
      url !== null &&
      (url.protocol === "https:" || url.protocol === "http:") &&
      sites.includes(url.hostname.toLowerCase());
    (ours ? onSite : offSite).push(line);
  }
  return { onSite, offSite, tooMany: lines.length > INDEXNOW_MAX_URLS };
}

export function IndexNowSend({
  projectId,
  domain,
  checkKeyFile,
  onClose,
}: {
  projectId: string;
  domain: string;
  /** Opens the key file again; true when it's still in place. */
  checkKeyFile: () => Promise<boolean>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const helpId = useId();
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<
    (ReturnType<typeof sortPages> & { keyOk: boolean }) | null
  >(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{
    at: string;
    data: SubmitResult;
  } | null>(null);
  const [error, setError] = useState("");

  const check = useMutation({
    mutationFn: checkKeyFile,
    onSuccess: (keyOk) => setChecked({ ...sortPages(text, domain), keyOk }),
    onError: (failure) => setError(getStandardErrorMessage(failure)),
  });
  const send = useMutation({
    mutationFn: (urls: string[]) =>
      submitIndexNowUrls({
        data: {
          projectId,
          urls,
          attested: true,
          attestationVersion: INDEXNOW_ATTESTATION.version,
        },
      }),
    onSuccess: (data) => {
      setConfirming(false);
      setResult({ at: formatWhen(new Date().toISOString()), data });
      void queryClient.invalidateQueries({
        queryKey: ["indexnow-history", projectId],
      });
    },
    onError: (failure) => {
      setConfirming(false);
      setError(getStandardErrorMessage(failure));
    },
  });

  if (result)
    return (
      <IndexNowResult
        result={result}
        domain={domain}
        checkKeyFile={checkKeyFile}
        onDone={onClose}
      />
    );

  const ready = checked !== null && !check.isPending;
  const sendable =
    ready && checked.keyOk && !checked.tooMany ? checked.onSite.length : 0;
  const offSite = checked?.offSite ?? [];

  return (
    <div className="flex flex-col gap-3.5 rounded-3xl bg-muted p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 className="font-semibold">Send pages to IndexNow</h3>
        <span className="text-sm text-muted-foreground">
          Step 1 of 2: check them
        </span>
      </div>
      <label className="flex flex-col gap-1.5 text-sm text-(--body)">
        Pages you added, changed or removed
        <Textarea
          rows={5}
          spellCheck={false}
          value={text}
          placeholder={`https://${domain}/new-page`}
          aria-describedby={helpId}
          onChange={(event) => {
            setText(event.target.value);
            setChecked(null);
            setError("");
          }}
        />
      </label>
      <p id={helpId} className="text-sm text-muted-foreground">
        One address per line, up to {MAX_URLS_TEXT}. Include pages you deleted
        or moved, so Bing drops them. Don’t add pages that haven’t changed:
        search engines may slow down for sites that send too often.
      </p>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <Button
          variant="outline"
          pending={check.isPending}
          disabled={splitUrls(text).length === 0}
          onClick={() => {
            setError("");
            check.mutate();
          }}
        >
          {check.isPending ? "Checking…" : "Check pages"}
        </Button>
        <span className="text-sm text-muted-foreground">
          Checking sends nothing.
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <ul
        aria-label="Checks"
        aria-live="polite"
        className="divide-y divide-border rounded-xl border border-border bg-card"
      >
        <CheckRow
          name="Key file still opens"
          mark={ready ? (checked.keyOk ? "pass" : "fail") : null}
          why={
            ready && !checked.keyOk
              ? "Fix the key file above, then check again."
              : undefined
          }
          state={
            !ready
              ? "Not checked yet"
              : checked.keyOk
                ? "Passed"
                : "Did not pass"
          }
          checking={check.isPending}
        />
        <CheckRow
          name={`Pages are on ${domain}`}
          mark={ready ? (offSite.length ? "warn" : "pass") : null}
          why={
            offSite.length
              ? `${plural(offSite.length)} on another site will be left out: ${offSite.slice(0, 3).join(", ")}`
              : undefined
          }
          state={
            !ready
              ? "Not checked yet"
              : offSite.length
                ? `${plural(offSite.length)} left out`
                : "Passed"
          }
          checking={check.isPending}
        />
        <CheckRow
          name={`${MAX_URLS_TEXT} pages or fewer`}
          mark={ready ? (checked.tooMany ? "fail" : "pass") : null}
          why={
            ready && checked.tooMany
              ? "Split the list and send it in parts."
              : undefined
          }
          state={
            !ready
              ? "Not checked yet"
              : checked.tooMany
                ? "Did not pass"
                : "Passed"
          }
          checking={check.isPending}
        />
      </ul>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <Button disabled={sendable === 0} onClick={() => setConfirming(true)}>
          {sendable > 0 ? `Send ${plural(sendable)}` : "Send"}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <span className="text-sm text-muted-foreground">
          {!ready
            ? "Check the pages first."
            : sendable > 0
              ? "You’ll confirm before anything is sent."
              : "No pages left to send."}
        </span>
      </div>
      {confirming && checked ? (
        <AttestationDialog
          sendLabel="Send to search engines"
          title={`Send ${plural(sendable)} to search engines?`}
          warning={`Only send pages of sites you own or manage, and only pages that were added, changed or removed. Sending pages you don't have the right to submit breaks the search engines' rules and can get your account removed from ${PRODUCT_NAME}.`}
          attestation={INDEXNOW_ATTESTATION.text.replace("{site}", domain)}
          pending={send.isPending}
          onSend={() => send.mutate(checked.onSite)}
          onClose={() => setConfirming(false)}
        >
          <p className="text-(--body)">
            Bing, Yandex, Seznam, Naver, Yep and the other IndexNow search
            engines are asked to visit these pages on {domain}. Nothing on your
            site changes.
          </p>
          <p className="text-muted-foreground">
            The same page can’t be sent again for 10 minutes.
          </p>
        </AttestationDialog>
      ) : null}
    </div>
  );
}
