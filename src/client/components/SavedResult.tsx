import {
  hashKey,
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { formatRelativeTimestamp } from "@/client/features/backlinks/backlinksPageUtils";
import { REFRESH_HEADERS } from "@/shared/saved-results";

// Queries a Refresh is re-running: their next fetch buys the result again.
const refreshing = new Set<string>();

/**
 * Pass to a saved result's server function call. Opening a result shows its
 * saved copy; inside a Refresh it sends the header that fetches it again.
 */
export function refreshHeaders({ queryKey }: { queryKey: QueryKey }) {
  return refreshing.delete(hashKey(queryKey)) ? REFRESH_HEADERS : undefined;
}

/** Re-runs the shown queries under these keys as a Refresh. */
function useRefresh(queryKeys: QueryKey[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      Promise.all(
        queryKeys.map((queryKey) => {
          for (const query of queryClient
            .getQueryCache()
            .findAll({ queryKey, type: "active" }))
            refreshing.add(query.queryHash);
          return queryClient.refetchQueries(
            { queryKey, type: "active" },
            { throwOnError: true },
          );
        }),
      ),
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
