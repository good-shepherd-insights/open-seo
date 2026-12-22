/** The report types the app writes itself, as stored in a report's skill. Names live in reportTypes.ts. */
export const APP_REPORT_SKILLS = {
  siteAudit: "site-audit-report",
  actionPlan: "action-plan",
  domainOverview: "domain-overview-report",
  blockReport: "block-report",
} as const;

export type AppReportSkill =
  (typeof APP_REPORT_SKILLS)[keyof typeof APP_REPORT_SKILLS];
