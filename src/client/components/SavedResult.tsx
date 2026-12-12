import {
  hashKey,
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { formatRelativeTimestamp } from "@/client/features/backlinks/backlinksPageUtils";
import { REFRESH_HEADER } from "@/shared/saved-results";

// Queries a Refresh is re-running: their next fetch buys the result again.
const refreshing = new Set<string>();

/**
 * Pass to a saved result's server function call. Opening a result shows its
 * saved copy; inside a Refresh it sends the header that fetches it again.
 */
export function refreshHeaders({ queryKey }: { queryKey: QueryKey }) {
  return refreshing.has(hashKey(queryKey))
    ? { [REFRESH_HEADER]: "1" }
    : undefined;
}

/** Re-runs the shown queries under these keys as a Refresh. */
function useRefresh(queryKeys: QueryKey[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const hashes = queryKeys.flatMap((queryKey) =>
        queryClient
          .getQueryCache()
          .findAll({ queryKey, type: "active" })
          .map((query) => query.queryHash),
      );
      for (const hash of hashes) refreshing.add(hash);
      // The header stays on until the Refresh settles, so its retries fetch too.
      try {
        await Promise.all(
          queryKeys.map((queryKey) =>
            queryClient.refetchQueries(
              { queryKey, type: "active" },
              { throwOnError: true },
            ),
          ),
        );
      } finally {
        for (const hash of hashes) refreshing.delete(hash);
      }
    },
  });
}

/** When a saved result was fetched, and the Refresh that buys it again. */
export function SavedStamp({
  savedAt,
  queryKeys,
}: {
  savedAt: string;
  queryKeys: QueryKey[];
}) {
  const refresh = useRefresh(queryKeys);
  return (
    <span className="flex items-center gap-1">
      <span className="text-sm text-muted-foreground">
        Updated {formatRelativeTimestamp(savedAt)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label="Refresh data"
        title="Refresh data"
        disabled={refresh.isPending}
        onClick={() => refresh.mutate()}
      >
        <RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
      </Button>
    </span>
  );
}
