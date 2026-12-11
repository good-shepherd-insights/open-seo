import { DomainResultRepository } from "@/server/features/domain/repositories/DomainResultRepository";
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

/**
 * Keeps a Backlinks result with its date. A result served again from the cache
 * carries its first fetch time, so it is stored once.
 */
export async function keepBacklinksResult(
  kind: "backlinks_overview" | "backlinks" | "referring_domains" | "top_pages",
  context: { projectId: string; organizationId: string },
  request: { target: string } & Record<string, unknown>,
  result: { fetchedAt: string },
) {
  try {
    const { projectId: _projectId, ...params } = request;
    const requestKey = await buildCacheKey(`saved:${kind}`, {
      organizationId: context.organizationId,
      ...params,
    });
    const stored = await DomainResultRepository.getLatest(
      context.projectId,
      requestKey,
      result.fetchedAt,
    );
    if (stored) return;
    await DomainResultRepository.save({
      projectId: context.projectId,
      kind,
      domain: request.target,
      requestKey,
      result,
    });
  } catch (error) {
    console.error("backlinks.saved-result.write failed:", error);
  }
}
