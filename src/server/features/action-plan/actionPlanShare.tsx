import { renderToStaticMarkup } from "react-dom/server";
import { PRINT_DOCUMENT_CSS } from "@/client/components/PrintDocument";
import { ActionPlanPdf } from "@/client/features/action-plan/ActionPlanPdf";
import { ReportRepository } from "@/server/features/reports/repositories/ReportRepository";
import { ReportService } from "@/server/features/reports/services/ReportService";
import type { ActionPlan } from "@/shared/action-plan";
import type { ReportMetadata } from "@/types/schemas/reports";

// The Action plan's public link is a report: the plan is stored as one report
// document, so it shares through the Reports Share dialog, /s/<token>, its
// noindex and its revoke. The document is the plan's PDF content in one
// column, rewritten whenever a newer plan is saved, so the link always shows
// the latest plan. Reading it is a stored-document read: nothing is billed.

export const ACTION_PLAN_REPORT_TITLE = "Action plan";
const ACTION_PLAN_SKILL = "action-plan";

type SavedPlan = ActionPlan & { savedAt: string };

// One flat column on the page, full width on a phone.
const FLAT_CSS = `
html,body{margin:0;background:#f4f4f5}
.wp-flat{padding:24px 0}
.wp-flat .wp-sheet{width:auto;max-width:816px;min-height:0;margin:0 auto;box-shadow:none}
.wp-flat .wp-sheet:first-child{border-radius:12px 12px 0 0}
.wp-flat .wp-sheet:last-child{border-radius:0 0 12px 12px;padding-top:0}
@media print{body>.wp-doc{display:block!important}}
@media (max-width:640px){
  .wp-flat{padding:0}
  .wp-flat .wp-sheet{padding:20px 16px;border-radius:0!important}
  .wp-flat .wp-sheet:last-child{padding-top:0}
  .wp-flat .hd{flex-wrap:wrap}
  .wp-flat .hd>span{text-align:left}
  .wp-flat .kp{grid-template-columns:1fr}
  .wp-flat .tb{font-size:12px!important}
}
`;

const escapeText = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function renderActionPlanHtml(plan: SavedPlan): string {
  const body = renderToStaticMarkup(
    <div className="wp-doc wp-flat">
      <ActionPlanPdf plan={plan} flat />
    </div>,
  );
  const title = escapeText(`Action plan · ${plan.business.name}`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title><style>${PRINT_DOCUMENT_CSS}${FLAT_CSS}</style></head><body>${body}</body></html>`;
}

function summaryOf(plan: SavedPlan): string {
  return [plan.business.name, plan.summary].filter(Boolean).join(". ");
}

/**
 * Writes the plan into its report. With `create` false it only refreshes a
 * report that already exists and is older than the plan, so a plan nobody
 * shared never becomes a report.
 */
export async function syncActionPlanReport(input: {
  projectId: string;
  organizationId: string;
  userId: string;
  plan: SavedPlan;
  create: boolean;
}): Promise<ReportMetadata | null> {
  const found = await ReportRepository.findReportByTitle(
    input.projectId,
    ACTION_PLAN_REPORT_TITLE,
  );
  const existing = found
    ? await ReportService.getReport(input.projectId, found.id)
    : null;
  if (existing && existing.skill !== ACTION_PLAN_SKILL) {
    // A report someone else saved under the same title: leave it alone.
    return null;
  }
  if (!existing && !input.create) return null;
  if (existing && !input.create && existing.updatedAt >= input.plan.savedAt) {
    return existing;
  }
  const saved = await ReportService.saveReport({
    projectId: input.projectId,
    organizationId: input.organizationId,
    reportId: existing?.id,
    title: ACTION_PLAN_REPORT_TITLE,
    summary: summaryOf(input.plan).slice(0, 500),
    html: renderActionPlanHtml(input.plan),
    skill: ACTION_PLAN_SKILL,
    createdBy: "Waypoint",
    createdByUserId: input.userId,
  });
  return ReportService.getReport(input.projectId, saved.reportId);
}
