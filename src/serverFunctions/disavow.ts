import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  assertSamAddon,
  collectSpamReferringDomains,
  estimateSpamReferringDomainsCredits,
} from "@/server/features/backlinks/services/disavowService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { backlinksOverviewInputSchema } from "@/types/schemas/backlinks";

/** Free: prices the fetch from the overview's referring-domains total. */
export const estimateDisavowFile = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      referringDomains: z.number().int().nonnegative().nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    await assertSamAddon(context);
    return estimateSpamReferringDomainsCredits(data.referringDomains);
  });

/** Fetches every spam-flagged referring domain; charges per 1,000-row page. */
export const buildDisavowDomains = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(backlinksOverviewInputSchema)
  .handler(async ({ data, context }) => {
    await assertSamAddon(context);
    return collectSpamReferringDomains(
      { target: data.target, scope: data.scope },
      context,
    );
  });
