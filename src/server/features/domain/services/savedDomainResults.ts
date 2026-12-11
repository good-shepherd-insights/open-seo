import { DomainResultRepository } from "@/server/features/domain/repositories/DomainResultRepository";
import type { z } from "zod";
import { buildCacheKey } from "@/server/lib/r2-cache";

type SavedResult = {
  projectId: string;
  kind: Parameters<typeof DomainResultRepository.save>[0]["kind"];
  domain: string;
  requestKey: string;
};

/**
 * The app's saved result for this request (it passes freshAfter; agents do
 * not). A failed read falls through to the cache, never fails the lookup.
 */
export async function readSavedDomainResult(
  projectId: string,
  requestKey: string,
  freshAfter: string | undefined,
): Promise<unknown> {
  if (freshAfter === undefined) return null;
  try {
    return await DomainResultRepository.getLatest(
      projectId,
      requestKey,
      freshAfter,
    );
  } catch (error) {
    console.error("domain.saved-result.read failed:", error);
    return null;
  }
}

/** Logged on failure: the user already has the result in hand. */
export async function saveDomainResult(
  saved: SavedResult,
  result: { fetchedAt: string },
) {
  try {
    await DomainResultRepository.save({ ...saved, result });
  } catch (error) {
    console.error("domain.saved-result.write failed:", error);
  }
}

type BacklinksKind =
  | "backlinks_overview"
  | "backlinks"
  | "referring_domains"
  | "top_pages";

/**
 * A Backlinks result for the app: the saved copy fetched at or after
 * freshAfter, however old, else a fetch (which skips cache entries older than
 * freshAfter). Each fetched result is kept with its date, once.
 */
export async function savedBacklinksResult<T extends { fetchedAt: string }>(
  kind: BacklinksKind,
  context: { projectId: string; organizationId: string },
  request: { target: string; freshAfter?: string } & Record<string, unknown>,
  schema: z.ZodType<T>,
  fetch: (freshAfter: string | undefined) => Promise<T>,
): Promise<T> {
  const { projectId: _projectId, freshAfter, ...params } = request;
  const requestKey = await buildCacheKey(`saved:${kind}`, {
    organizationId: context.organizationId,
    ...params,
  });
  const saved = schema.safeParse(
    await readSavedDomainResult(context.projectId, requestKey, freshAfter),
  );
  if (saved.success) return saved.data;

  const result = await fetch(freshAfter);
  try {
    // A cache hit carries its first fetch time: already kept.
    const stored = await DomainResultRepository.getLatest(
      context.projectId,
      requestKey,
      result.fetchedAt,
    );
    if (!stored) {
      await DomainResultRepository.save({
        projectId: context.projectId,
        kind,
        domain: request.target,
        requestKey,
        result,
      });
    }
  } catch (error) {
    console.error("backlinks.saved-result.write failed:", error);
  }
  return result;
}
