import { z } from "zod";
import { IndexNowService } from "@/server/features/indexnow/services/IndexNowService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { indexNowUrlsSchema } from "@/types/schemas/indexnow";

const inputSchema = {
  projectId: projectIdSchema,
  urls: indexNowUrlsSchema.describe(
    "Absolute URLs on the project's website (any subdomain) that were added, changed, redirected or removed.",
  ),
} as const;

type Args = z.infer<z.ZodObject<typeof inputSchema>>;

export const submitIndexNowUrlsTool = {
  name: "submit_indexnow_urls",
  config: {
    title: "Submit URLs to IndexNow",
    description:
      "Tell Bing, Yandex, Seznam, Naver, Yep, and other IndexNow search engines that pages on the project's website changed, so they recrawl them sooner. Google does not use IndexNow. Submit only new, updated, redirected, or removed pages, not the whole site. Works only after IndexNow is set up in Site Audit with the site's own key file and someone on the project has sent once there and ticked the confirmation; sites on Wix, Shopify, GoDaddy or Duda already send by themselves and are refused. Pages sent in the last 10 minutes are left out, and a host IndexNow asked to slow down is refused until the time in its result. Uses no credits. To check a page's Google index status, use inspect_urls.",
    inputSchema,
    outputSchema: z.looseObject({
      hosts: z.array(
        z.looseObject({
          host: z.string(),
          urlCount: z.number(),
          status: z.string(),
          message: z.string(),
          retryAt: z.string().nullable(),
        }),
      ),
      leftOut: z.array(z.looseObject({ url: z.string(), reason: z.string() })),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: false,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const { auth } = context;
    const result = await IndexNowService.submit(
      { projectId: args.projectId, organizationId: auth.organizationId },
      {
        userId: auth.userId,
        role: auth.role,
        source: auth.caller ?? "mcp",
        attested: false,
      },
      args.urls,
    );
    const lines = [
      ...result.hosts.map(
        (host) =>
          `${host.host}: ${host.status}, ${host.urlCount} sent. ${host.message}${host.retryAt ? ` Opens again at ${host.retryAt}.` : ""}`,
      ),
      ...(result.leftOut.length > 0
        ? [
            `Left out ${result.leftOut.length} URL${result.leftOut.length === 1 ? "" : "s"}: ${result.leftOut.map((item) => `${item.url} (${item.reason})`).join(", ")}.`,
          ]
        : []),
    ];
    return mcpResponse({
      text: lines.join("\n"),
      meta: buildProjectMeta(
        context,
        args.projectId,
        `/p/${args.projectId}/audit#indexnow`,
      ),
      structuredContent: result,
    });
  }),
};
