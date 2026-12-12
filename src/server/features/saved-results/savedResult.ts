import { getRequest } from "@tanstack/react-start/server";
import { SavedResultRepository } from "@/server/features/saved-results/SavedResultRepository";
import { buildCacheKey, skipCacheWrittenBefore } from "@/server/lib/r2-cache";
import { REFRESH_HEADERS } from "@/shared/saved-results";

/** A list comes back as it was; any other result carries the date it was fetched. */
type Saved<T> = T extends unknown[] ? T : T & { savedAt: string };

/**
 * Every result the app fetches goes through here, from its server function.
 * It opens the newest saved copy of the request, however old; only the app's
 * Refresh fetches again. Each fetch is kept with its date, as history.
 * Agents call the services directly and keep the cache's expiry.
 */
export async function savedResult<T extends object>(input: {
  kind: string;
  context: { projectId: string; organizationId: string };
  /** The site, keyword or brand the result is about. */
  target: string;
  /**
   * The request, hashed with the organization into the key its results are
   * stored under; or a ready key (a tool's cache key, used since before this).
   */
  request: Record<string, unknown> | string;
  fetch: () => Promise<T>;
  /** False for a result that must not be kept, such as "not connected". */
  keep?: (result: T) => boolean;
}): Promise<Saved<T>> {
  const { projectId, organizationId } = input.context;
  const requestKey =
    typeof input.request === "string"
      ? input.request
      : // Rows are found by project too, so the key needs no projectId.
        await buildCacheKey(`saved:${input.kind}`, {
          ...input.request,
          projectId: undefined,
          organizationId,
        });
  const refresh = getRequest().headers.has(Object.keys(REFRESH_HEADERS)[0]);

  if (!refresh) {
    const saved = await SavedResultRepository.getNewest(projectId, [
      requestKey,
    ]).catch((error: unknown) => {
      console.error("saved-result.read failed:", error);
      return null;
    });
    // shortcut: a saved payload is trusted as T; give a kind a schema if its result's shape changes.
    if (saved) return withDate(saved.payload as T, saved.fetchedAt);
  }

  const startedAt = new Date().toISOString();
  const result = refresh
    ? await skipCacheWrittenBefore(startedAt, input.fetch)
    : await input.fetch();
  const savedAt =
    "fetchedAt" in result && typeof result.fetchedAt === "string"
      ? result.fetchedAt
      : startedAt;
  if (input.keep?.(result) === false) return withDate(result, savedAt);
  // The result is paid for and in hand: a failed write must not fail it.
  await SavedResultRepository.save({
    projectId,
    kind: input.kind,
    target: input.target,
    requestKey,
    payload: result,
    fetchedAt: savedAt,
  }).catch((error: unknown) => {
    console.error("saved-result.write failed:", error);
  });
  return withDate(result, savedAt);
}

function withDate<T extends object>(result: T, savedAt: string) {
  return (Array.isArray(result) ? result : { ...result, savedAt }) as Saved<T>;
}

/**
 * A server function handler whose result is saved: the request is its input,
 * the target its project's site.
 */
export function savedHandler<
  A extends {
    data: Record<string, unknown>;
    context: {
      projectId: string;
      organizationId: string;
      project: { domain: string | null };
    };
  },
  T extends object,
>(
  kind: string,
  handler: (args: A) => Promise<T>,
  keep?: (result: T) => boolean,
) {
  return (args: A) =>
    savedResult({
      kind,
      context: args.context,
      target: args.context.project.domain ?? "",
      request: args.data,
      fetch: () => handler(args),
      keep,
    });
}
