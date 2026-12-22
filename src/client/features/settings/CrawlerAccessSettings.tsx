import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { cn } from "cn";
import { useState } from "react";
import { toast } from "sonner";
import {
  CrawlerAccessForm,
  crawlerCredentialsQueryKey,
} from "@/client/features/crawler-access/CrawlerAccessForm";
import {
  deleteCrawlerCredential,
  listCrawlerCredentials,
} from "@/serverFunctions/crawlerAccess";
import { isCrawlerAccessExpired } from "@/shared/crawler-access";
import { formatRunDay } from "@/client/features/dashboard/cardParts";
import { STACK } from "@/client/components/table/stacked";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";

/**
 * Shopify crawler-access signatures saved on this project. The audit crawler
 * replays them per host, and other projects in the organization that audit
 * the same host pick them up too.
 */
export function CrawlerAccessSettings({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [isAdding, setIsAdding] = useState(false);

  const credentialsQuery = useQuery({
    queryKey: crawlerCredentialsQueryKey,
    queryFn: () => listCrawlerCredentials(),
    select: (rows) => rows.filter((row) => row.projectId === projectId),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCrawlerCredential({ data: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: crawlerCredentialsQueryKey,
      });
      toast.success("Crawler access removed");
    },
  });

  const credentials = credentialsQuery.data ?? [];

  return (
    <Card size="lg">
      <CardHeader className={isAdding ? "border-b" : undefined}>
        <CardTitle>
          <h2>Shopify</h2>
        </CardTitle>
        <CardAction className="self-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAdding((value) => !value)}
          >
            {isAdding ? "Cancel" : "Connect"}
          </Button>
        </CardAction>
      </CardHeader>
      {isAdding ? (
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">
            Let the audit crawler through Shopify. Paste the signature you
            created in Shopify admin under Online Store &rarr; Preferences
            &rarr; Crawler access. Every audit of that domain in your
            organization sends it with each request.
          </p>
          <CrawlerAccessForm
            projectId={projectId}
            initialHost=""
            onSaved={() => setIsAdding(false)}
          />
        </CardContent>
      ) : null}
      {credentialsQuery.isError || credentials.length > 0 ? (
        <CardContent>
          {credentialsQuery.isError ? (
            <p className="text-sm text-destructive">
              We couldn't load your crawler access.
            </p>
          ) : credentials.length > 0 ? (
            <TableCard>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Domain</TableHead>
                    <TableHead className={STACK.sm.column}>Type</TableHead>
                    <TableHead className={STACK.sm.column}>Added</TableHead>
                    <TableHead className={STACK.sm.column}>Expires</TableHead>
                    <TableHead className={cn(STACK.sm.column, "w-10")} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {credentials.map((credential) => {
                    const expires = (
                      <>
                        {credential.expiresAt
                          ? formatRunDay(credential.expiresAt)
                          : "Unknown"}
                        {isCrawlerAccessExpired(credential.expiresAt) && (
                          <Badge variant="destructive" className="ml-2">
                            Expired
                          </Badge>
                        )}
                      </>
                    );
                    const remove = (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove crawler access for ${credential.host}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(credential.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    );
                    return (
                      <TableRow key={credential.id}>
                        {/* Phones show only this cell: it ends on the card's content edge. */}
                        <TableCell className="[overflow-wrap:anywhere] max-sm:pr-4">
                          {/* Phones: the remove button sits on the domain's row, tops aligned. */}
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0">{credential.host}</span>
                            <span className="shrink-0 sm:hidden">{remove}</span>
                          </div>
                          {/* Phones: the details stack under the domain instead of scrolling sideways. */}
                          <dl className={STACK.sm.list}>
                            <dt>Type</dt>
                            <dd>Shopify signature</dd>
                            <dt>Added</dt>
                            <dd>{formatRunDay(credential.createdAt)}</dd>
                            <dt>Expires</dt>
                            {/* The badge wraps under the date here: a gap, not its ml-2, keeps it aligned. */}
                            <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 [&>span]:ml-0">
                              {expires}
                            </dd>
                          </dl>
                        </TableCell>
                        <TableCell
                          className={cn(
                            STACK.sm.column,
                            "text-muted-foreground",
                          )}
                        >
                          Shopify signature
                        </TableCell>
                        <TableCell
                          className={cn(
                            STACK.sm.column,
                            "text-muted-foreground",
                          )}
                        >
                          {formatRunDay(credential.createdAt)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            STACK.sm.column,
                            "text-muted-foreground",
                          )}
                        >
                          {expires}
                        </TableCell>
                        <TableCell className={STACK.sm.column}>
                          {remove}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableCard>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
