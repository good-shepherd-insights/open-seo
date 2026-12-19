import { createServerFn } from "@tanstack/react-start";
import { IndexNowService } from "@/server/features/indexnow/services/IndexNowService";
import { AppError } from "@/server/lib/errors";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { INDEXNOW_ATTESTATION } from "@/shared/indexnow";
import {
  indexNowProjectSchema,
  setIndexNowBuilderSchema,
  submitIndexNowUrlsSchema,
} from "@/types/schemas/indexnow";

export const getIndexNowSetup = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(indexNowProjectSchema)
  .handler(async ({ context }) => IndexNowService.getSetup(context));

export const setIndexNowBuilder = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(setIndexNowBuilderSchema)
  .handler(async ({ data, context }) =>
    IndexNowService.setBuilder(context, context, data.builder),
  );

export const checkIndexNowKeyFiles = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(indexNowProjectSchema)
  .handler(async ({ context }) =>
    IndexNowService.checkKeyFiles(context, context),
  );

export const submitIndexNowUrls = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(submitIndexNowUrlsSchema)
  .handler(async ({ data, context }) => {
    // The page showed an older confirmation: ask again rather than record a
    // tick against wording the person didn't see.
    if (data.attestationVersion !== INDEXNOW_ATTESTATION.version) {
      throw new AppError(
        "VALIDATION_ERROR",
        "The confirmation changed. Reload the page and confirm again.",
      );
    }
    return IndexNowService.submit(
      context,
      {
        userId: context.userId,
        role: context.role,
        source: "app",
        attested: true,
      },
      data.urls,
    );
  });

export const getIndexNowHistory = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(indexNowProjectSchema)
  .handler(async ({ context }) => IndexNowService.getHistory(context));
