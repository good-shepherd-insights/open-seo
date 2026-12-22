import {
  hashKey,
  partialMatchKey,
  skipToken,
  useMutation,
  useQueryClient,
  type QueryCacheNotifyEvent,
  type QueryKey,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { formatRelativeTimestamp } from "@/client/features/backlinks/backlinksPageUtils";
import { getErrorCode } from "@/client/lib/error-messages";
import { REFRESH_HEADER, SAVED_ONLY_HEADER } from "@/shared/saved-results";

// Queries a Refresh is re-running: their next fetch buys the result again.
const refreshing = new Set<string>();
// Queries a Run click is fetching: with nothing saved, they buy the result.
const running = new Set<string>();
// Key prefixes a submitted search opens, until each is bound to its query.
let submitted: QueryKey[] = [];
// The exact queries a submit opened with nothing loaded: each may buy once.
const opened = new Set<string>();
// The last submit's own navigation is still to come.
let submitNavigationPending = false;

/**
 * Pass to a saved result's server function call. Opening a result shows its
 * saved copy; inside a Refresh it sends the header that fetches it again.
 */
export function refreshHeaders({ queryKey }: { queryKey: QueryKey }) {
  return refreshing.has(hashKey(queryKey))
    ? { [REFRESH_HEADER]: "1" }
    : undefined;
}

/**
 * Pass to a paid result's server function call. Opening reads the saved copy
 * only (NOT_SAVED when there is none); only Run or Refresh fetches.
 */
export function paidHeaders(ctx: { queryKey: QueryKey }) {
  const key = hashKey(ctx.queryKey);
  if (opened.delete(key) || running.has(key)) return refreshHeaders(ctx);
  return refreshHeaders(ctx) ?? { [SAVED_ONLY_HEADER]: "1" };
}

/**
 * Call from a search form's submit, with the key prefixes of the results it
 * opens: a submitted search is a click, so those fetch on a miss.
 */
export function runOnSubmit(prefixes: QueryKey[]) {
  submitted = prefixes;
  opened.clear();
  submitNavigationPending = true;
}

/**
 * Call on every router navigation. The submit's own navigation keeps its arm,
 * even when it opens another page; any later one (leaving, back, a link)
 * drops it, so returning to a search never buys without a click.
 */
export function disarmOnNavigate() {
  if (submitNavigationPending) {
    submitNavigationPending = false;
    return;
  }
  submitted = [];
  opened.clear();
}

/**
 * Subscribe to the query cache: binds each submitted prefix to the first
 * enabled query it opens, so only that request may buy. A cached result
 * spends the prefix without buying; any later key (a filter, sort or page)
 * finds nothing armed and opens saved copies only.
 */
export function bindSubmittedRuns(event: QueryCacheNotifyEvent) {
  if (event.type !== "observerAdded") return;
  const { enabled, queryFn } = event.observer.options;
  if (
    queryFn === skipToken ||
    (typeof enabled === "function" ? enabled(event.query) : enabled) === false
  )
    return;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the cache's events type every key as any; a query key is an array
  const queryKey = event.query.queryKey as QueryKey;
  const index = submitted.findIndex((prefix) =>
    partialMatchKey(queryKey, prefix),
  );
  if (index < 0) return;
  submitted.splice(index, 1);
  if (event.query.state.data === undefined) opened.add(event.query.queryHash);
}

/** A paid query that found no saved copy: show Run, not an error. */
export function isNotSaved(error: unknown) {
  return getErrorCode(error) === "NOT_SAVED";
}

/** Re-runs the shown queries under these keys as a Refresh. */
export function useRefresh(queryKeys: QueryKey[]) {
  return useRerun(queryKeys, refreshing);
}

/** Runs the shown paid queries under these keys: they fetch on a miss. */
function useRun(queryKeys: QueryKey[]) {
  return useRerun(queryKeys, running);
}

/** The Run that fetches a paid result nothing has saved yet. */
export function RunButton({
  queryKeys,
  credits,
}: {
  queryKeys: QueryKey[];
  /** The page's own estimate, when it has one. */
  credits?: number;
}) {
  const run = useRun(queryKeys);
  return (
    <Button disabled={run.isPending} onClick={() => run.mutate()}>
      {credits === undefined ? "Run" : `Run for ${credits} credits`}
    </Button>
  );
}

function useRerun(queryKeys: QueryKey[], marks: Set<string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const hashes = queryKeys.flatMap((queryKey) =>
        queryClient
          .getQueryCache()
          .findAll({ queryKey, type: "active" })
          .map((query) => query.queryHash),
      );
      for (const hash of hashes) marks.add(hash);
      // The mark stays on until the run settles, so its retries fetch too.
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
        for (const hash of hashes) marks.delete(hash);
      }
    },
  });
}

/** When a saved result was fetched, and the Refresh that buys it again. */
export function SavedStamp({
  savedAt,
  queryKeys,
  area,
}: {
  savedAt: string;
  queryKeys: QueryKey[];
  /** Where the result is for, named before the time. */
  area?: string | null;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <span className="text-sm whitespace-nowrap text-muted-foreground">
        {area ? `${area} · ` : ""}
        {savedLabel(savedAt)}
      </span>
      <SavedRefresh queryKeys={queryKeys} />
    </span>
  );
}

/** "Updated <when>", for a header's meta line. */
export function savedLabel(savedAt: string) {
  return `Updated ${formatRelativeTimestamp(savedAt)}`;
}

/** The Refresh alone, for headers that show the time in their meta line. */
export function SavedRefresh({
  queryKeys,
  compact,
}: {
  queryKeys: QueryKey[];
  /** Sized to sit beside small toolbar buttons. */
  compact?: boolean;
}) {
  const refresh = useRefresh(queryKeys);
  return (
    <Button
      variant="ghost"
      size={compact ? "icon-sm" : "icon"}
      className={compact ? undefined : "size-11"}
      aria-label="Refresh data"
      title="Refresh data"
      disabled={refresh.isPending}
      onClick={() => refresh.mutate()}
    >
      <RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
    </Button>
  );
}
