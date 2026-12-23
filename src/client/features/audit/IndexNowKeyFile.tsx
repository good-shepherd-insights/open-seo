import type { ReactNode } from "react";
import { cn } from "cn";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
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

export function downloadKeyFile(key: string) {
  const url = URL.createObjectURL(new Blob([key], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${key}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex min-w-0 gap-3">
      <span
        aria-hidden
        className="size-6 flex-none rounded-full bg-foreground text-center text-xs leading-6 font-semibold text-background"
      >
        {n}
      </span>
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </li>
  );
}

/** The muted "Add your key file" box; its content depends on the step. */
export function KeyFileBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-3xl bg-muted p-4 sm:p-6">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold">Add your key file</h3>
          <span className="text-sm text-muted-foreground">
            One time, a few minutes
          </span>
        </div>
        <p className="mt-1 max-w-[760px] text-(--body)">
          The key file proves the site is yours. IndexNow reads it before it
          takes any page {PRODUCT_NAME} sends. Leave it in place for as long as
          you use IndexNow.
        </p>
      </div>
      {children}
    </div>
  );
}

/** The three steps and the check, once the key exists. */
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
    <KeyFileBox>
      <ol aria-label="Steps" className="flex flex-col gap-3.5">
        <Step n={1}>
          Download your key file.
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button
              variant="outline"
              onClick={() => downloadKeyFile(indexNowKey)}
            >
              Download key file
            </Button>
            <span className="text-sm text-(--body)">{fileName}</span>
          </span>
        </Step>
        <Step n={2}>
          Upload it to the top folder of your site, the same place as your home
          page. Don’t rename it or change what’s inside.
        </Step>
        <Step n={3}>
          Check that it opens at this address:{" "}
          <SafeExternalLink
            url={`https://${domain}/${fileName}`}
            label={`https://${domain}/${fileName}`}
            // The flex users get the icon's 4px from gap-1; this inline link needs a margin.
            className="inline text-foreground underline underline-offset-2 [&_svg]:ml-1"
          />
        </Step>
      </ol>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
        className="flex flex-col gap-2"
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
            separate
          />
        ))}
      </ul>
    </KeyFileBox>
  );
}

/** One row of a check list: a pass/fail/warn mark, its name, and its state. */
export function CheckRow({
  name,
  mark,
  why,
  state,
  checking,
  separate,
}: {
  name: string;
  mark: "pass" | "fail" | "warn" | null;
  why?: string;
  state: string;
  checking: boolean;
  /** A white row of its own that stacks on phones, not a line in a bordered list. */
  separate?: boolean;
}) {
  const shown = checking ? null : mark;
  const tone =
    shown === "pass"
      ? "success"
      : shown === "fail"
        ? "destructive"
        : shown === "warn"
          ? "warning"
          : "secondary";
  return (
    <li
      className={cn(
        "flex items-start gap-3 px-4 py-3",
        separate &&
          "rounded-xl bg-card max-sm:flex-col max-sm:gap-2 sm:items-center sm:gap-4",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block wrap-anywhere">{name}</span>
        {why && !checking ? (
          <span
            className={cn(
              "block text-sm wrap-anywhere",
              shown === "fail"
                ? "text-destructive"
                : shown === "warn"
                  ? "text-warning"
                  : "text-muted-foreground",
            )}
          >
            {why}
          </span>
        ) : null}
      </span>
      <Badge variant={tone} className="h-auto min-h-6 py-1 whitespace-normal">
        {checking ? "Checking…" : state}
      </Badge>
    </li>
  );
}
