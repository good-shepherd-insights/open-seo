import { createServerFn } from "@tanstack/react-start";
import { BacklinksService } from "@/server/features/backlinks/services/BacklinksService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { DashboardToolRunService } from "@/server/features/dashboard/services/DashboardToolRunService";
import { keepBacklinksResult } from "@/server/features/domain/services/savedDomainResults";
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
    const profile = await BacklinksService.profileOverview(
      {
        target: data.target,
        scope: data.scope,
      },
      context,
    );
    await DashboardToolRunService.recordBacklinksOverview(
      context.projectId,
      profile.overview,
    );
    await keepBacklinksResult(
      "backlinks_overview",
      context,
      data,
      profile.overview,
    );
    return profile.overview;
  });

export const getBacklinksRows = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(backlinksRowsPageRequestSchema)
  .handler(async ({ data, context }) => {
    const page = await BacklinksService.profileBacklinksPage(data, context, {
      hideSpam: data.hideSpam ?? true,
    });
    await keepBacklinksResult("backlinks", context, data, page);
    return page;
  });

export const getBacklinksReferringDomains = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(referringDomainsPageRequestSchema)
  .handler(async ({ data, context }) => {
    const page = await BacklinksService.profileReferringDomainsPage(
      data,
      context,
      WEB_SPAM_OPTIONS,
    );
    await DashboardToolRunService.recordTopReferringDomains(
      { ...data, projectId: context.projectId },
      page.rows,
    );
    await keepBacklinksResult("referring_domains", context, data, page);
    return page;
  });

export const getBacklinksTopPages = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(topPagesPageRequestSchema)
  .handler(async ({ data, context }) => {
    const page = await BacklinksService.profileTopPagesPage(data, context);
    await keepBacklinksResult("top_pages", context, data, page);
    return page;
  });
