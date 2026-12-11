import { createServerFn } from "@tanstack/react-start";
import { backlinksServiceFor } from "@/server/features/backlinks/services/BacklinksService";
import {
  backlinksOverviewSchema,
  backlinksRowsPageResultSchema,
  referringDomainsPageResultSchema,
  topPagesPageResultSchema,
} from "@/server/features/backlinks/services/backlinksOverviewSchema";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { DashboardToolRunService } from "@/server/features/dashboard/services/DashboardToolRunService";
import { savedBacklinksResult } from "@/server/features/domain/services/savedDomainResults";
import {
  backlinksOverviewInputSchema,
  backlinksRowsPageRequestSchema,
  referringDomainsPageRequestSchema,
  topPagesPageRequestSchema,
} from "@/types/schemas/backlinks";

// Referring-domain scores aggregate multiple links and retain their own filters.
const WEB_SPAM_OPTIONS = { hideSpam: false };

export const getBacklinksOverview = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(backlinksOverviewInputSchema)
  .handler(async ({ data, context }) => {
    const overview = await savedBacklinksResult(
      "backlinks_overview",
      context,
      data,
      backlinksOverviewSchema,
      async (freshAfter) =>
        (
          await backlinksServiceFor(freshAfter).profileOverview(
            { target: data.target, scope: data.scope },
            context,
          )
        ).overview,
    );
    await DashboardToolRunService.recordBacklinksOverview(
      context.projectId,
      overview,
    );
    return overview;
  });

export const getBacklinksRows = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(backlinksRowsPageRequestSchema)
  .handler(async ({ data, context }) => {
    return savedBacklinksResult(
      "backlinks",
      context,
      data,
      backlinksRowsPageResultSchema,
      (freshAfter) =>
        backlinksServiceFor(freshAfter).profileBacklinksPage(data, context, {
          hideSpam: data.hideSpam ?? true,
        }),
    );
  });

export const getBacklinksReferringDomains = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(referringDomainsPageRequestSchema)
  .handler(async ({ data, context }) => {
    const page = await savedBacklinksResult(
      "referring_domains",
      context,
      data,
      referringDomainsPageResultSchema,
      (freshAfter) =>
        backlinksServiceFor(freshAfter).profileReferringDomainsPage(
          data,
          context,
          WEB_SPAM_OPTIONS,
        ),
    );
    await DashboardToolRunService.recordTopReferringDomains(
      { ...data, projectId: context.projectId },
      page.rows,
    );
    return page;
  });

export const getBacklinksTopPages = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(topPagesPageRequestSchema)
  .handler(async ({ data, context }) => {
    return savedBacklinksResult(
      "top_pages",
      context,
      data,
      topPagesPageResultSchema,
      (freshAfter) =>
        backlinksServiceFor(freshAfter).profileTopPagesPage(data, context),
    );
  });
