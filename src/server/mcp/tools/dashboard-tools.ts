import { z } from "zod";
import { DashboardSiteService } from "@/server/features/dashboard/services/DashboardSiteService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import {
  formatMcpTable,
  positionCell,
  sectionTableBudget,
  truncatedCell,
  type McpTableColumn,
} from "@/server/mcp/table";

const inputSchema = { projectId: projectIdSchema } as const;
type Args = z.infer<z.ZodObject<typeof inputSchema>>;

type Stored = Awaited<
  ReturnType<typeof DashboardSiteService.getStoredBacklinks>
>;
type LinkRow = NonNullable<Stored["all"]>["value"][number];
type DomainRow = NonNullable<Stored["newDomains"]>["value"][number];

const LINK_COLUMNS: McpTableColumn<LinkRow>[] = [
  { header: "from", value: (row) => row.urlFrom, format: truncatedCell(80) },
  { header: "to", value: (row) => row.urlTo, format: truncatedCell(80) },
  { header: "anchor", value: (row) => row.anchor, format: truncatedCell(40) },
  { header: "dofollow", value: (row) => row.isDofollow },
  { header: "domain rank", value: (row) => row.domainFromRank },
  { header: "first seen", value: (row) => row.firstSeen },
  { header: "last seen", value: (row) => row.lastSeen },
];

const DOMAIN_COLUMNS: McpTableColumn<DomainRow>[] = [
  { header: "domain", value: (row) => row.domain },
  { header: "backlinks", value: (row) => row.backlinks },
  { header: "first seen", value: (row) => row.firstSeen },
];

const storedSection = <T>(
  title: string,
  stored: { value: T[]; fetchedAt: string } | null,
  columns: McpTableColumn<T>[],
) =>
  !stored
    ? null
    : `${title}, checked ${stored.fetchedAt} (${stored.value.length}):\n${
        stored.value.length === 0
          ? "None."
          : formatMcpTable(stored.value, columns, sectionTableBudget(4))
      }`;

export const getDashboardBacklinksTool = {
  name: "get_dashboard_backlinks",
  config: {
    title: "Get dashboard backlinks",
    description:
      "Read the backlinks the project's dashboard last stored for its website: the New backlinks card (referring domains first seen in the past week) and the New, Lost and Active backlinks tables (up to 25 links each), each with fetchedAt, when it was checked. Stored results only: uses no credits and never runs a new check, so results can be old; a table never checked is null. For a fresh or fuller backlink profile, use get_backlinks_profile, which uses credits.",
    inputSchema,
    outputSchema: z.looseObject({
      newDomains: looseObjectOutputSchema.nullable(),
      newLinks: looseObjectOutputSchema.nullable(),
      lost: looseObjectOutputSchema.nullable(),
      all: looseObjectOutputSchema.nullable(),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const meta = buildProjectMeta(
      context,
      args.projectId,
      `/p/${args.projectId}`,
    );
    const domain = context.project.domain;
    const stored = domain
      ? await DashboardSiteService.getStoredBacklinks(
          domain,
          context.billing.organizationId,
        )
      : { newDomains: null, newLinks: null, lost: null, all: null };
    const sections = [
      storedSection("New referring domains", stored.newDomains, DOMAIN_COLUMNS),
      storedSection("New backlinks", stored.newLinks, LINK_COLUMNS),
      storedSection("Lost backlinks", stored.lost, LINK_COLUMNS),
      storedSection("Active backlinks", stored.all, LINK_COLUMNS),
    ].filter((section) => section !== null);
    return mcpResponse({
      text: !domain
        ? "This project has no website yet, so no backlinks were checked. Add the website in the project's settings."
        : sections.length === 0
          ? "No backlinks checked yet. Open Backlinks on the dashboard to run a check."
          : `Stored dashboard backlinks for ${domain}.\n\n${sections.join("\n\n")}`,
      meta,
      structuredContent: stored,
    });
  }),
};

type QueryRow = {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
};

const QUERY_COLUMNS: McpTableColumn<QueryRow>[] = [
  { header: "query", value: (row) => row.query },
  { header: "clicks", value: (row) => row.clicks },
  { header: "impressions", value: (row) => row.impressions },
  { header: "position", value: (row) => row.position, format: positionCell },
];

export const getDashboardNewKeywordsTool = {
  name: "get_dashboard_new_keywords",
  config: {
    title: "Get dashboard new keywords",
    description:
      "Read the dashboard's New keywords card: Google Search Console queries with at least 10 impressions in the last 7 days that had none in the 28 days before, top 25 by impressions. Search Console data only: uses no credits. Results are kept for a day. For other Search Console questions, use get_search_console_performance.",
    inputSchema,
    outputSchema: z.looseObject({
      connected: z.boolean(),
      hasSearchData: z.boolean(),
      rows: z.array(looseObjectOutputSchema),
      startDate: z.string(),
      endDate: z.string(),
      baselineStartDate: z.string(),
      fetchedAt: z.string(),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: true,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const result = await DashboardSiteService.getEmergingQueries(
      args.projectId,
      context.billing.organizationId,
    );
    const { value } = result;
    const text = !value.connected
      ? "Google Search Console isn't connected for this project, so there are no new keywords to show. Connect it in the project's Settings → Integrations."
      : !value.hasSearchData
        ? `Search Console has no search data for ${value.startDate} to ${value.endDate} yet.`
        : value.rows.length === 0
          ? `No new keywords from ${value.startDate} to ${value.endDate}: no query with 10+ impressions was new against ${value.baselineStartDate} onward.`
          : `New keywords from ${value.startDate} to ${value.endDate}, absent from ${value.baselineStartDate} until then (checked ${result.fetchedAt}${result.stale ? ", an older result: the refresh failed" : ""}):\n${formatMcpTable(value.rows, QUERY_COLUMNS)}`;
    return mcpResponse({
      text,
      meta: buildProjectMeta(context, args.projectId, `/p/${args.projectId}`),
      structuredContent: { ...value, fetchedAt: result.fetchedAt },
    });
  }),
};
