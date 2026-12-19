import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { CardShell } from "@/client/components/CardShell";
import { PermissionHint } from "@/client/components/PermissionHint";
import { QueryError } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Button } from "@/client/components/ui/button";
import {
  BING_INDEXNOW_URL,
  IndexNowHistory,
} from "@/client/features/audit/IndexNowHistory";
import { IndexNowSend } from "@/client/features/audit/IndexNowSend";
import {
  KeyFileStep,
  keyFileReady,
} from "@/client/features/audit/IndexNowKeyFile";
import { useOrgPermission } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  checkIndexNowKeyFiles,
  getIndexNowSetup,
  setIndexNowBuilder,
} from "@/serverFunctions/indexnow";
import { PRODUCT_NAME } from "@/shared/branding";
import {
  BUILT_IN_BUILDERS,
  INDEXNOW_BUILDER_NAMES,
  INDEXNOW_BUILDERS,
  NO_FILE_BUILDERS,
  type IndexNowBuilder,
} from "@/shared/indexnow";

const BUILT_IN_COPY: Partial<Record<IndexNowBuilder, string>> = {
  wix: "On a Premium plan, Wix sends your changes for you. Free Wix sites can’t use IndexNow.",
  shopify: "Shopify sends your changes for you.",
  godaddy:
    "Bing lists GoDaddy Website Builder as sending your changes for you.",
  duda: "Duda sends your changes for you.",
};

/** What the picked builder needs; the key file flow covers "other". */
function BuilderAdvice({
  builder,
  canManage,
  onUseKeyFile,
}: {
  builder: IndexNowBuilder;
  canManage: boolean;
  onUseKeyFile: () => void;
}) {
  const name = INDEXNOW_BUILDER_NAMES[builder];
  const box = "flex flex-col gap-2.5 rounded-lg border p-4";
  if (BUILT_IN_BUILDERS.includes(builder))
    return (
      <div className={cn(box, "border-success/60")}>
        <strong className="font-medium">
          {name} already sends to IndexNow
        </strong>
        <p className="max-w-3xl text-foreground/80">{BUILT_IN_COPY[builder]}</p>
        <p className="max-w-3xl text-foreground/80">
          To see it working, open IndexNow in Bing Webmaster Tools. It lists the
          pages your site sent and when.
        </p>
        <p className="text-sm text-muted-foreground">
          {PRODUCT_NAME} won’t send for this site too, so Bing doesn’t get every
          change twice.
        </p>
        <SafeExternalLink
          url={BING_INDEXNOW_URL}
          label="Open Bing Webmaster Tools"
          className="inline-flex min-h-11 w-fit items-center gap-1 text-foreground underline underline-offset-2"
        />
      </div>
    );
  if (builder === "wordpress")
    return (
      <div className={cn(box, "border-border")}>
        <strong className="font-medium">
          Turn it on in one WordPress plugin
        </strong>
        <p className="max-w-3xl text-foreground/80">
          A plugin sends each page the moment you publish, update or delete it,
          which {PRODUCT_NAME} can’t see from outside. Use only one of these, or
          Bing gets every change more than once.
        </p>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-foreground/80">
          <li>
            If you already use Yoast SEO, Rank Math, All in One SEO or SEOPress,
            turn on IndexNow in its settings.
          </li>
          <li>
            If you use none of them, install the IndexNow plugin made by
            Microsoft Bing.
          </li>
        </ul>
        {canManage ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            Prefer to send from {PRODUCT_NAME} instead?
            <Button variant="outline" onClick={onUseKeyFile}>
              Add the {PRODUCT_NAME} key file
            </Button>
          </p>
        ) : null}
      </div>
    );
  if (NO_FILE_BUILDERS.includes(builder))
    return (
      <div className={cn(box, "border-border")}>
        <strong className="font-medium">
          {PRODUCT_NAME} can’t send for a {name} site
        </strong>
        <p className="max-w-3xl text-foreground/80">
          IndexNow only takes pages from a site that shows a small key file at
          its main address. {name} doesn’t let you add files there, so{" "}
          {PRODUCT_NAME} can’t send for this site.
        </p>
        <p className="max-w-3xl text-foreground/80">
          If your domain runs through Cloudflare, turn on Crawler Hints in
          Cloudflare. It sends your changes to IndexNow for you, on every
          Cloudflare plan.
        </p>
        <p className="text-sm text-muted-foreground">
          Bing still finds your pages through your sitemap, on its own schedule.
        </p>
      </div>
    );
  return null;
}

export function IndexNowSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const canManage = useOrgPermission({ integration: ["manage"] });
  const setupKey = ["indexnow-setup", projectId];
  const setup = useQuery({
    queryKey: setupKey,
    queryFn: () => getIndexNowSetup({ data: { projectId } }),
  });
  const keyFlow = setup.data?.builder === "other" && Boolean(setup.data.key);
  const keyFiles = useQuery({
    queryKey: ["indexnow-key-files", projectId],
    queryFn: () => checkIndexNowKeyFiles({ data: { projectId } }),
    // Only managers may check: it makes the server fetch the site.
    enabled: keyFlow && canManage,
    // Website edits elsewhere don't invalidate this, so recheck on each visit.
    staleTime: 0,
  });
  const pick = useMutation({
    mutationFn: (builder: IndexNowBuilder) =>
      setIndexNowBuilder({ data: { projectId, builder } }),
    // Saving "other" creates the key on the server, so read the setup again.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: setupKey }),
  });
  const [sending, setSending] = useState(false);

  if (setup.isPending) return null;
  if (setup.isError)
    return (
      <QueryError
        error={setup.error}
        fallback="Could not load IndexNow"
        onRetry={() => void setup.refetch()}
      />
    );
  const { domain, key, builder } = setup.data;
  const ready = keyFlow && keyFileReady(keyFiles.data?.hosts);
  const picked = pick.isPending ? pick.variables : builder;

  return (
    <section aria-label="IndexNow">
      <CardShell
        title="Submit your site to Bing with IndexNow"
        action={
          canManage && ready && !sending ? (
            <Button onClick={() => setSending(true)}>Send pages</Button>
          ) : null
        }
      >
        <div className="flex flex-col gap-4 text-[15px]">
          <p className="max-w-3xl text-sm text-muted-foreground">
            {ready
              ? `Key file in place on ${domain}. Bing and the other IndexNow search engines get each list. Free, uses no credits.`
              : "IndexNow tells Bing the moment a page is added, changed or removed, so it can visit sooner. Yandex, Seznam, Naver, Yep and the other IndexNow search engines get the same list. Google doesn’t use IndexNow. Free, uses no credits."}
          </p>
          {!domain ? (
            <p className="text-sm text-muted-foreground">
              Add your website in General settings to use IndexNow.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2.5">
                <h3 id="indexnow-builder-h" className="font-medium">
                  What is {domain} built on?
                </h3>
                <p className="text-sm text-muted-foreground">
                  Some builders already send to IndexNow for you. Pick yours and{" "}
                  {PRODUCT_NAME} shows the one step you need.
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="indexnow-builder-h"
                  className="flex flex-wrap gap-2.5"
                >
                  {INDEXNOW_BUILDERS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={picked === option}
                      disabled={!canManage || pick.isPending}
                      onClick={() => pick.mutate(option)}
                      className={cn(
                        "min-h-11 rounded-lg border px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
                        picked === option
                          ? "border-primary font-semibold text-foreground"
                          : "border-border text-foreground/80 disabled:opacity-60",
                      )}
                    >
                      {INDEXNOW_BUILDER_NAMES[option]}
                    </button>
                  ))}
                </div>
                {canManage ? null : (
                  <PermissionHint action="set up IndexNow for this project" />
                )}
                {pick.isError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {getStandardErrorMessage(pick.error)}
                  </p>
                ) : null}
              </div>
              {builder ? (
                <BuilderAdvice
                  builder={builder}
                  canManage={canManage}
                  onUseKeyFile={() => pick.mutate("other")}
                />
              ) : null}
              {keyFlow && key ? (
                ready ? (
                  <p role="status" className="text-success">
                    Your key file is in place. You can send pages to IndexNow
                    now.
                  </p>
                ) : (
                  <KeyFileStep
                    domain={domain}
                    indexNowKey={key}
                    hosts={keyFiles.data?.hosts}
                    checking={keyFiles.isFetching}
                    onCheck={() => void keyFiles.refetch()}
                  />
                )
              ) : null}
              {keyFiles.isError ? (
                <QueryError
                  error={keyFiles.error}
                  fallback="Could not check the key file"
                  onRetry={() => void keyFiles.refetch()}
                />
              ) : null}
              {canManage && sending && ready ? (
                <IndexNowSend
                  projectId={projectId}
                  domain={domain}
                  checkKeyFile={async () =>
                    keyFileReady((await keyFiles.refetch()).data?.hosts)
                  }
                  onClose={() => setSending(false)}
                />
              ) : null}
              <IndexNowHistory projectId={projectId} />
            </>
          )}
        </div>
      </CardShell>
    </section>
  );
}
