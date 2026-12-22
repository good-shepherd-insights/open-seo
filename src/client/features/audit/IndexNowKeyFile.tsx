import { Check, Download, X } from "lucide-react";
import { cn } from "cn";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Button } from "@/client/components/ui/button";
import type { checkIndexNowKeyFiles } from "@/serverFunctions/indexnow";
import { PRODUCT_NAME } from "@/shared/branding";

type KeyFileHost = Awaited<
  ReturnType<typeof checkIndexNowKeyFiles>
>["hosts"][number];

const KEY_FILE_STATES: Record<
  KeyFileHost["status"],
  { label: string; why?: string }
> = {
  found: { label: "Found" },
  missing: {
    label: "Not found",
    why: "The address shows “page not found”. Upload the file to the top folder, next to your home page, not inside another folder.",
  },
  wrong_content: {
    label: "Wrong text",
    why: "The file opens, but the text inside isn’t your key. Download it again and upload it without changing it.",
  },
  moved: {
    label: "Moved",
    why: "This address sends visitors on to another address, and IndexNow doesn’t follow it there. Put the file where it opens without moving.",
  },
  unreachable: { label: "Couldn’t reach this address" },
};

// A host that forwards to another one or doesn't load has no pages to
// submit, so it doesn't need the file.
const isUnused = (host: KeyFileHost) =>
  host.status === "moved" || host.status === "unreachable";

/** True when every host that serves pages shows the key file. */
export const keyFileReady = (hosts: KeyFileHost[] | undefined) => {
  const used = hosts?.filter((host) => !isUnused(host)) ?? [];
  return used.length > 0 && used.every((host) => host.status === "found");
};

function downloadKeyFile(key: string) {
  const url = URL.createObjectURL(new Blob([key], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${key}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

export function KeyFileStep({
  domain,
  indexNowKey,
  hosts,
  checking,
  onCheck,
}: {
  domain: string;
  indexNowKey: string;
  hosts: KeyFileHost[] | undefined;
  checking: boolean;
  onCheck: () => void;
}) {
  const used = hosts?.filter((host) => !isUnused(host)) ?? [];
  // Until the check answers, list both addresses without a status.
  const shown: { host: string; status?: KeyFileHost["status"] }[] = !hosts
    ? [{ host: domain }, { host: `www.${domain}` }]
    : used.length > 0
      ? used
      : hosts;
  const fileName = `${indexNowKey}.txt`;
  return (
    <div className="flex flex-col gap-3.5 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 className="font-medium">Add your key file</h3>
        <span className="text-sm text-muted-foreground">
          One time, a few minutes
        </span>
      </div>
      <p className="max-w-3xl text-foreground/80">
        The key file proves the site is yours. IndexNow reads it before it takes
        any page {PRODUCT_NAME} sends. Leave it in place for as long as you use
        IndexNow.
      </p>
      <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-foreground/80">
        <li>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            Download your key file.
            <Button
              variant="outline"
              onClick={() => downloadKeyFile(indexNowKey)}
            >
              <Download aria-hidden />
              Download key file
            </Button>
            <code className="text-sm break-all">{fileName}</code>
          </span>
        </li>
        <li>
          Upload it to the top folder of your site, the same place as your home
          page. Don’t rename it or change what’s inside.
        </li>
        <li>
          Check that it opens at this address:{" "}
          <SafeExternalLink
            url={`https://${domain}/${fileName}`}
            label={`https://${domain}/${fileName}`}
            className="inline-flex items-center gap-1 break-all text-foreground underline underline-offset-2"
          />
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <Button pending={checking} onClick={onCheck}>
          {checking ? "Checking…" : hosts ? "Check again" : "Check key file"}
        </Button>
        <span className="text-sm text-muted-foreground">
          Checking only opens the file. Nothing is sent.
        </span>
      </div>
      <ul
        aria-label="Key file checks"
        aria-live="polite"
        className="border-t border-border"
      >
        {shown.map(({ host, status }) => (
          <CheckRow
            key={host}
            name={`https://${host}/${fileName}`}
            mark={
              !status || status === "unreachable"
                ? null
                : status === "found"
                  ? "pass"
                  : "fail"
            }
            why={status ? KEY_FILE_STATES[status].why : undefined}
            state={status ? KEY_FILE_STATES[status].label : "Not checked yet"}
            checking={checking}
          />
        ))}
      </ul>
    </div>
  );
}

/** One row of a check list: a pass/fail/warn mark, its name, and its state. */
export function CheckRow({
  name,
  mark,
  why,
  state,
  checking,
}: {
  name: string;
  mark: "pass" | "fail" | "warn" | null;
  why?: string;
  state: string;
  checking: boolean;
}) {
  const tone = checking
    ? "text-info"
    : mark === "pass"
      ? "text-success"
      : mark === "fail"
        ? "text-destructive"
        : mark === "warn"
          ? "text-amber-700 dark:text-warning"
          : "text-muted-foreground";
  const shown = checking ? null : mark;
  return (
    <li className="flex items-start gap-3 border-b border-border py-2.5">
      <span
        className={cn(
          "mt-px inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-background",
          !shown
            ? "border-2 border-border"
            : shown === "pass"
              ? "bg-success"
              : shown === "fail"
                ? "bg-destructive"
                : "bg-warning",
        )}
      >
        {!shown ? null : shown === "pass" ? (
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
        ) : (
          <X aria-hidden className="size-3.5" strokeWidth={3} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block wrap-anywhere">{name}</span>
        {why && !checking ? (
          <span className={cn("block text-sm wrap-anywhere", tone)}>{why}</span>
        ) : null}
      </span>
      <span className={cn("shrink-0 text-sm", tone)}>
        {checking ? "Checking…" : state}
      </span>
    </li>
  );
}
