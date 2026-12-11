import { useQuery } from "@tanstack/react-query";
import { getErrorCode } from "@/client/lib/error-messages";
import { getDomainOverview } from "@/serverFunctions/domain";
import type { ResearchScope } from "@/shared/researchScope";

type Input = {
  projectId: string;
  domain: string;
  scope: ResearchScope;
  locationCode: number | undefined;
  freshAfter?: string;
};

export function domainOverviewQueryKey(input: Input) {
  return [
    "domain-overview",
    input.projectId,
    input.domain.trim(),
    input.scope,
    input.locationCode,
    input.freshAfter,
  ];
}

export function useDomainOverviewQuery(input: Input) {
  const trimmedDomain = input.domain.trim();

  return useQuery({
    enabled: trimmedDomain !== "",
    queryKey: domainOverviewQueryKey(input),
    queryFn: () =>
      getDomainOverview({
        data: {
          projectId: input.projectId,
          domain: trimmedDomain,
          scope: input.scope,
          locationCode: input.locationCode,
          freshAfter: input.freshAfter,
        },
      }),
    staleTime: 5 * 60_000,
    // Out of credits, a retry cannot succeed, so show the get-credits card now.
    retry: (failureCount, error) =>
      failureCount < 3 && getErrorCode(error) !== "INSUFFICIENT_CREDITS",
  });
}
