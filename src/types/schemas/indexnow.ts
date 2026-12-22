import { z } from "zod";
import { INDEXNOW_BUILDERS, INDEXNOW_MAX_URLS } from "@/shared/indexnow";

export const indexNowUrlsSchema = z
  .array(z.string().max(2048))
  .min(1)
  .max(INDEXNOW_MAX_URLS);

export const indexNowProjectSchema = z.object({ projectId: z.string().min(1) });

export const setIndexNowBuilderSchema = indexNowProjectSchema.extend({
  builder: z.enum(INDEXNOW_BUILDERS),
});

// A send without the ticked confirmation is refused here, before any work.
export const submitIndexNowUrlsSchema = indexNowProjectSchema.extend({
  urls: indexNowUrlsSchema,
  attested: z.literal(true),
  attestationVersion: z.string().min(1),
});
