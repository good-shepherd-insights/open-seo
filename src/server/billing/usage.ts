import { sort, sumBy } from "remeda";
import { z } from "zod";
import {
  AUTUMN_SAM_CREDITS_FEATURE_ID,
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
  autumnSeoDataCreditsToUsd,
} from "@/shared/billing";
import { creditFeatureLabel } from "@/shared/billing-credit-features";
import {
  billing,
  type UsageEvent,
  type UsageTotals,
} from "@/server/billing-management/client";
import { ProjectRepository } from "@/server/features/projects/repositories/ProjectRepository";

const USAGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const USAGE_FEATURE_IDS = [
  AUTUMN_SEO_DATA_BALANCE_FEATURE_ID,
  AUTUMN_SEO_DATA_TOPUP_BALANCE_FEATURE_ID,
];

/** The organization's usage over the last 30 days, in USD, as the billing
 *  page charts it. */
export async function getOrganizationBillingUsage(
  organizationId: string,
  timezone: string,
) {
  const end = Date.now();
  const range = { start: end - USAGE_DAYS * DAY_MS, end };
  // One bin per day in the viewer's timezone, from 30 days ago to today.
  const totals = (group?: string) =>
    billing.usageTotals(
      organizationId,
      USAGE_FEATURE_IDS,
      range,
      timezone,
      // More groups than credit features, so none is folded into the
      // provider's own "Other". Past 20 projects in a day, the rest land in Other.
      group ? { by: group, max: 20 } : undefined,
    );
  // shortcut: the newest 1000 events only; page if an organization outgrows
  // that in 30 days.
  const listEvents = (featureId: string[]) =>
    billing.usageEvents(organizationId, featureId, range, 1000);
  const [
    byDay,
    byFeature,
    byProject,
    events,
    samSteps,
    projects,
    archivedProjects,
  ] = await Promise.all([
    totals(),
    // Every billed usage event names its feature, and its project when it
    // has one.
    totals("creditFeature"),
    totals("projectId"),
    listEvents(USAGE_FEATURE_IDS),
    // SAM spends its own credits: listed as charges, kept out of the USD
    // totals so the two units never mix.
    listEvents([AUTUMN_SAM_CREDITS_FEATURE_ID]),
    ProjectRepository.listProjects(organizationId),
    ProjectRepository.listArchivedProjects(organizationId),
  ]);

  // Only this organization's projects get a name; any other id reads as Other.
  const projectNames = new Map([
    ...projects.map((p) => [p.id, p.name] as const),
    ...archivedProjects.map((p) => [p.id, `${p.name} (archived)`] as const),
  ]);
  const projectDomains = new Map(
    [...projects, ...archivedProjects].map((p) => [p.id, p.domain] as const),
  );

  return {
    days: byDay.bins.map((bin) => ({
      date: bin.period,
      usd: autumnSeoDataCreditsToUsd(
        sumBy(USAGE_FEATURE_IDS, (featureId) => bin.values[featureId] ?? 0),
      ),
    })),
    features: usageRows(byFeature, creditFeatureLabel, "Other"),
    // Usage before projects were recorded, or with no project, is Workspace.
    projects: usageRows(
      byProject,
      (id) => projectNames.get(id) ?? "Other",
      "Workspace",
    ),
    charges: sort(
      [
        ...chargeRows(events, "credits"),
        ...chargeRows(samSteps, "SAM credits"),
      ],
      (a, b) => b.at - a.at,
    ).map(({ projectId, ...charge }) => ({
      ...charge,
      project: projectId
        ? (projectNames.get(projectId) ?? "Other")
        : "Workspace",
      domain: projectId ? (projectDomains.get(projectId) ?? null) : null,
    })),
  };
}

// What our charge sites put on an event (billing/charge, subscription.ts); anything else on
// it, or a value of another type, is ignored.
const chargePropertiesSchema = z.object({
  lockId: z.string().optional().catch(undefined),
  creditFeature: z.string().optional().catch(undefined),
  projectId: z.string().optional().catch(undefined),
  detail: z.string().optional().catch(undefined),
  label: z.string().optional().catch(undefined),
  operation: z.string().optional().catch(undefined),
  paths: z.array(z.string()).optional().catch(undefined),
});

/** One row per charge. A hold and its settle are separate
 *  usage events sharing a lockId, so they make one row whose credits are
 *  their sum; a released hold sums to zero and is hidden. */
function chargeRows(events: UsageEvent[], unit: "credits" | "SAM credits") {
  const groups = new Map<string, UsageEvent[]>();
  for (const event of events) {
    const { lockId } = chargePropertiesSchema.parse(event.properties);
    const key = lockId ?? event.id;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const rows = [...groups.values()].map((group) => {
    const properties = group.map((event) =>
      chargePropertiesSchema.parse(event.properties),
    );
    const first = <K extends keyof (typeof properties)[number]>(key: K) =>
      properties.map((p) => p[key]).find((value) => value !== undefined);
    const feature = first("creditFeature");
    return {
      at: Math.min(...group.map((event) => event.at)),
      tool: feature ? creditFeatureLabel(feature) : "Other",
      projectId: first("projectId") ?? null,
      // The caller's description, else the action's label (charge), else the
      // billed provider endpoints of older charges.
      detail:
        first("detail") ??
        first("label") ??
        first("operation") ??
        first("paths")?.join(", ") ??
        null,
      credits: sumBy(group, (event) => event.amount),
      unit,
    };
  });
  return rows.filter((row) => row.credits > 0);
}

/** USD per group label, largest first. Events without the property count
 *  under `ungroupedLabel`. */
function usageRows(
  usage: UsageTotals,
  labelFor: (group: string) => string,
  ungroupedLabel: string,
) {
  const creditsByLabel = new Map<string, number>();
  const addCredits = (label: string, credits: number) =>
    creditsByLabel.set(label, (creditsByLabel.get(label) ?? 0) + credits);
  let groupedCredits = 0;
  for (const bin of usage.bins) {
    for (const featureId of USAGE_FEATURE_IDS) {
      const groups = bin.groups[featureId] ?? {};
      for (const [group, credits] of Object.entries(groups)) {
        addCredits(labelFor(group), credits);
        groupedCredits += credits;
      }
    }
  }
  const totalCredits = sumBy(
    USAGE_FEATURE_IDS,
    (featureId) => usage.totals[featureId] ?? 0,
  );
  addCredits(ungroupedLabel, totalCredits - groupedCredits);

  // Refunds can leave a group at or below zero; those rows are hidden.
  return sort(
    [...creditsByLabel]
      .map(([label, credits]) => ({
        label,
        usd: autumnSeoDataCreditsToUsd(credits),
      }))
      .filter((row) => row.usd > 0),
    (a, b) => b.usd - a.usd,
  );
}

export type BillingUsage = Awaited<
  ReturnType<typeof getOrganizationBillingUsage>
>;
