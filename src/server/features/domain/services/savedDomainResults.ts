import { DomainResultRepository } from "@/server/features/domain/repositories/DomainResultRepository";

type SavedResult = {
  projectId: string;
  kind: "overview" | "keywords" | "pages";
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
