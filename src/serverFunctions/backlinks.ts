import { createServerFn } from "@tanstack/react-start";
import { BacklinksService } from "@/server/features/backlinks/services/BacklinksService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { DashboardToolRunService } from "@/server/features/dashboard/services/DashboardToolRunService";
import { savedResult } from "@/server/features/saved-results/savedResult";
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
    const overview = await savedResult({
      kind: "backlinks_overview",
      context,
      target: data.target,
      request: data,
      fetch: async () =>
        (
          await BacklinksService.profileOverview(
            { target: data.target, scope: data.scope },
            context,
          )
        ).overview,
    });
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
    return savedResult({
      kind: "backlinks",
      context,
      target: data.target,
      request: data,
      fetch: () =>
        BacklinksService.profileBacklinksPage(data, context, {
          hideSpam: data.hideSpam ?? true,
        }),
    });
  });

export const getBacklinksReferringDomains = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(referringDomainsPageRequestSchema)
  .handler(async ({ data, context }) => {
    const page = await savedResult({
      kind: "referring_domains",
      context,
      target: data.target,
      request: data,
      fetch: () =>
        BacklinksService.profileReferringDomainsPage(
          data,
          context,
          WEB_SPAM_OPTIONS,
        ),
    });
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
    return savedResult({
      kind: "top_pages",
      context,
      target: data.target,
      request: data,
      fetch: () => BacklinksService.profileTopPagesPage(data, context),
    });
  });
