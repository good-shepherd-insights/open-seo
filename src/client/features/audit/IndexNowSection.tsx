import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CardShell } from "@/client/components/CardShell";
import { PermissionHint } from "@/client/components/PermissionHint";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { IndexNowHistory } from "@/client/features/audit/IndexNowHistory";
import { IndexNowSend } from "@/client/features/audit/IndexNowSend";
import {
  downloadKeyFile,
  KeyFileBox,
  KeyFileStep,
  keyFileReady,
} from "@/client/features/audit/IndexNowKeyFile";
import { useOrgPermission } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  checkIndexNowKeyFiles,
  createIndexNowKey,
  getIndexNowSetup,
} from "@/serverFunctions/indexnow";

export function IndexNowSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const canManage = useOrgPermission({ integration: ["manage"] });
  const setupKey = ["indexnow-setup", projectId];
  const setup = useQuery({
    queryKey: setupKey,
    queryFn: () => getIndexNowSetup({ data: { projectId } }),
  });
  const keyFlow = Boolean(setup.data?.key);
  const keyFiles = useQuery({
    queryKey: ["indexnow-key-files", projectId],
    queryFn: () => checkIndexNowKeyFiles({ data: { projectId } }),
    // Only managers may check: it makes the server fetch the site.
    enabled: keyFlow && canManage,
    // Website edits elsewhere don't invalidate this, so recheck on each visit.
    staleTime: 0,
  });
  const create = useMutation({
    mutationFn: () => createIndexNowKey({ data: { projectId } }),
    onSuccess: ({ key }) => {
      downloadKeyFile(key);
      return queryClient.invalidateQueries({ queryKey: setupKey });
    },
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
  const { domain, key } = setup.data;
  const ready = keyFlow && keyFileReady(keyFiles.data?.hosts);

  return (
    // Phones: Send pages comes after the meta text (CardDescription is order-last; same order, so DOM order puts the action after it).
    <section
      aria-label="IndexNow"
      className="max-sm:[&>[data-slot=card]>[data-slot=card-header]>[data-slot=card-action]]:order-last"
    >
      <CardShell
        title="Submit your site to Bing with IndexNow"
        meta={
          <span className="block max-w-[760px]">
            {ready
              ? `Key file in place on ${domain}. Bing and the other IndexNow search engines get each list. Free, uses no credits.`
              : "IndexNow tells Bing the moment a page is added, changed or removed, so it can visit sooner. Yandex, Seznam, Naver, Yep and the other IndexNow search engines get the same list. Google doesn’t use IndexNow. Free, uses no credits."}
          </span>
        }
        action={
          canManage && ready && !sending ? (
            <Button onClick={() => setSending(true)}>Send pages</Button>
          ) : null
        }
      >
        <div className="flex flex-col gap-5 text-[15px]">
          {!domain ? (
            <p className="text-sm text-muted-foreground">
              Add your website in General settings to use IndexNow.
            </p>
          ) : (
            <>
              {ready ? (
                <p role="status" className="flex flex-wrap items-center gap-3">
                  <Badge variant="success">
                    <span className="size-1.5 rounded-full bg-current" />
                    Ready
                  </Badge>
                  Your key file is in place. You can send pages to IndexNow now.
                </p>
              ) : null}
              {!key ? (
                <KeyFileBox>
                  {canManage ? (
                    <Button
                      className="w-fit"
                      pending={create.isPending}
                      onClick={() => create.mutate()}
                    >
                      Download key file
                    </Button>
                  ) : (
                    <PermissionHint action="set up IndexNow for this project" />
                  )}
                </KeyFileBox>
              ) : !ready ? (
                <KeyFileStep
                  domain={domain}
                  indexNowKey={key}
                  hosts={keyFiles.data?.hosts}
                  checking={keyFiles.isFetching}
                  onCheck={() => void keyFiles.refetch()}
                />
              ) : null}
              {canManage || ready || !key ? null : (
                <PermissionHint action="set up IndexNow for this project" />
              )}
              {create.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  {getStandardErrorMessage(create.error)}
                </p>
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
