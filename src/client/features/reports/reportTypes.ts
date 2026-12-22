import { APP_REPORT_SKILLS, type AppReportSkill } from "@/shared/report-types";

/**
 * The skills an agent runs to write a report. The slug is what a report
 * stores; the name is what people see as the report's type.
 */
export const SKILLS = [
  {
    slug: "seo-coach",
    name: "SEO coaching",
    blurb: "Explains where you stand and picks your next step.",
  },
  {
    slug: "seo-project-setup",
    name: "Project setup",
    blurb: "Saves your goals, competitors, and key pages as shared context.",
  },
  {
    slug: "seo-audit",
    name: "SEO audit",
    blurb: "One-page site audit built around a single do-this-week action.",
  },
  {
    slug: "ai-visibility-audit",
    name: "AI visibility audit",
    blurb: "Finds the few changes most likely to get you cited in AI answers.",
  },
  {
    slug: "ai-prompt-research",
    name: "AI prompt research",
    blurb:
      "Finds what people ask ChatGPT about your market and who gets cited.",
  },
  {
    slug: "keyword-research",
    name: "Keyword research",
    blurb: "Finds keyword opportunities from a few seed topics.",
  },
  {
    slug: "keyword-clustering",
    name: "Keyword groups",
    blurb: "Groups keywords by intent and maps them to pages.",
  },
  {
    slug: "competitive-landscape",
    name: "Competitive landscape",
    blurb: "Maps who wins in your market and why.",
  },
  {
    slug: "competitor-analysis",
    name: "Competitor analysis",
    blurb: "Studies one competitor's keywords, content, and backlinks.",
  },
  {
    slug: "link-prospecting",
    name: "Link opportunities",
    blurb: "Finds link prospects and drafts outreach.",
  },
  {
    slug: "local-seo",
    name: "Local SEO",
    blurb: "Audits a Google Business Profile and Maps visibility.",
  },
  {
    slug: "seo-report",
    name: "SEO report",
    blurb: "Saves any of the above as a report on your Reports page.",
  },
] as const;

/** Names of the types the app writes itself; a new one without a name fails tsc. A template's name still wins over these. */
const APP_REPORT_NAMES: Record<AppReportSkill, string> = {
  [APP_REPORT_SKILLS.siteAudit]: "Site audit",
  [APP_REPORT_SKILLS.actionPlan]: "Action plan",
  [APP_REPORT_SKILLS.domainOverview]: "Domain overview",
  [APP_REPORT_SKILLS.blockReport]: "Report",
};

const NAMES = new Map<string, string>([
  ...SKILLS.map(({ slug, name }) => [slug, name] as const),
  ...Object.entries(APP_REPORT_NAMES),
]);

/** A report's type as people see it; no type or an unknown slug is an em dash, never the slug. */
export function reportTypeName(slug: string | null): string {
  return NAMES.get(slug ?? "") ?? "—";
}
