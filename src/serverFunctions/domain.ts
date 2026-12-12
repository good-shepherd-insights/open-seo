import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  domainOverviewSchema,
  domainKeywordSuggestionsSchema,
  domainKeywordsPageRequestSchema,
  domainPagesPageRequestSchema,
} from "@/types/schemas/domain";
import { DomainService } from "@/server/features/domain/services/DomainService";
import { recordResearchStep } from "@/server/features/activation/researchActivation";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import { DashboardToolRunService } from "@/server/features/dashboard/services/DashboardToolRunService";
import { savedResult } from "@/server/features/saved-results/savedResult";
import { overviewRequestKey } from "@/server/features/domain/services/DomainService";
import { keywordsPageKey } from "@/server/features/domain/services/domainKeywordsPage";
import { pagesPageKey } from "@/server/features/domain/services/domainPagesPage";
import { parseResearchTargetOrThrow } from "@/server/lib/domainUtils";

function shouldUseDomainE2eFixtures() {
  return import.meta.env.VITE_E2E_DOMAIN_FIXTURES === "1";
}

async function getDomainE2eFixtures() {
  return import("../../tests/fixtures/domain-overview-fixtures");
}

export const getDomainOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(domainOverviewSchema)
  .handler(async ({ data, context }) => {
    const input = {
      ...data,
      ...resolveLabsMarket(data, context.project),
      projectId: context.projectId,
    };
    if (shouldUseDomainE2eFixtures()) {
      const fixtures = await getDomainE2eFixtures();
      return fixtures.getFixtureOverview(input.domain);
    }

    const target = parseResearchTargetOrThrow(input.domain, input.scope);
    const saved = await savedResult({
      kind: "overview",
      context,
      target: target.hostname,
      // One entry per hostname: every scope shares the overview.
      request: await overviewRequestKey({
        organizationId: context.organizationId,
        projectId: context.projectId,
        domain: target.hostname,
        locationCode: input.locationCode,
        languageCode: input.languageCode,
      }),
      fetch: () => DomainService.getOverview(input, context),
    });
    const overview = {
      ...saved,
      scope: target.scope,
      displayTarget: target.display,
    };
    await Promise.all([
      recordResearchStep(context.projectId, "competitor"),
      DashboardToolRunService.recordDomainOverview(input, overview),
    ]);
    return overview;
  });

export const getDomainKeywordSuggestions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(domainKeywordSuggestionsSchema)
  .handler(async ({ data, context }) => {
    const input = {
      ...data,
      ...resolveLabsMarket(data, context.project),
      organizationId: context.organizationId,
      projectId: context.projectId,
    };
    return savedResult({
      kind: "domain_keyword_suggestions",
      context,
      target: data.domain,
      request: input,
      fetch: () => DomainService.getSuggestedKeywords(input, context),
    });
  });

export const getDomainKeywordsPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(domainKeywordsPageRequestSchema)
  .handler(async ({ data, context }) => {
    const input = {
      ...data,
      ...resolveLabsMarket(data, context.project),
      projectId: context.projectId,
    };
    if (shouldUseDomainE2eFixtures()) {
      const fixtures = await getDomainE2eFixtures();
      return fixtures.getFixtureKeywordsPage(input);
    }

    const page = await savedResult({
      kind: "keywords",
      context,
      target: input.domain,
      request: await keywordsPageKey(input, context.organizationId),
      fetch: () => DomainService.getKeywordsPage(input, context),
    });
    await DashboardToolRunService.recordDomainTopKeywords(input, page.keywords);
    return page;
  });

export const getDomainPagesPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(domainPagesPageRequestSchema)
  .handler(async ({ data, context }) => {
    const input = {
      ...data,
      ...resolveLabsMarket(data, context.project),
      projectId: context.projectId,
    };
    if (shouldUseDomainE2eFixtures()) {
      const fixtures = await getDomainE2eFixtures();
      return fixtures.getFixturePagesPage(input);
    }

    return savedResult({
      kind: "pages",
      context,
      target: input.domain,
      request: await pagesPageKey(input, context.organizationId),
      fetch: () => DomainService.getPagesPage(input, context),
    });
  });
