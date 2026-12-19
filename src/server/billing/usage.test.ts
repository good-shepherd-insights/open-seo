import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  totals: vi.fn(),
  events: vi.fn(),
  listProjects: vi.fn(),
  listArchivedProjects: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({
  billing: { usageTotals: mocks.totals, usageEvents: mocks.events },
}));
vi.mock("@/server/features/projects/repositories/ProjectRepository", () => ({
  ProjectRepository: {
    listProjects: mocks.listProjects,
    listArchivedProjects: mocks.listArchivedProjects,
  },
}));

import { getOrganizationBillingUsage } from "./usage";

const totals = { usage_credits: 300, topup_credits: 200 };

function grouped(
  usage_credits: Record<string, number>,
  topup_credits: Record<string, number>,
) {
  return {
    bins: [{ period: 1, values: {}, groups: { usage_credits, topup_credits } }],
    totals,
  };
}

beforeEach(() => {
  mocks.events.mockResolvedValue([]);
  mocks.listProjects.mockResolvedValue([
    { id: "p_live", name: "Live site", domain: "live.example" },
  ]);
  mocks.listArchivedProjects.mockResolvedValue([
    { id: "p_old", name: "Old site" },
  ]);
  mocks.totals.mockImplementation(
    async (_org, _features, _range, _tz, group?: { by: string }) => {
      if (group?.by === "creditFeature") {
        return grouped(
          { site_audit: 250, retired: 50, backlinks: -10 },
          { site_audit: 100 },
        );
      }
      if (group?.by === "projectId") {
        return grouped({ p_live: 200, p_foreign: 20 }, { p_old: 100 });
      }
      return {
        bins: [
          {
            period: 1,
            values: { usage_credits: 300, topup_credits: 200 },
            groups: {},
          },
          {
            period: 2,
            values: { usage_credits: 0, topup_credits: 0 },
            groups: {},
          },
        ],
        totals: {},
      };
    },
  );
});

const event = (
  id: string,
  at: number,
  amount: number,
  properties: Record<string, unknown>,
) => ({ id, at, feature: "usage_credits", amount, properties });

describe("getOrganizationBillingUsage", () => {
  it("totals both balances by day, by feature and by project", async () => {
    await expect(
      getOrganizationBillingUsage("org_1", "America/New_York"),
    ).resolves.toEqual({
      days: [
        { date: 1, usd: 0.5 },
        { date: 2, usd: 0 },
      ],
      // Other: 110 credits billing left ungrouped plus 50 of an unknown
      // feature. Backlinks nets below zero after a refund and is hidden.
      features: [
        { label: "Site Audit", usd: 0.35 },
        { label: "Other", usd: 0.16 },
      ],
      // Usage with no project is Workspace; a project id outside the
      // organization is never named.
      projects: [
        { label: "Live site", usd: 0.2 },
        { label: "Workspace", usd: 0.18 },
        { label: "Old site (archived)", usd: 0.1 },
        { label: "Other", usd: 0.02 },
      ],
      charges: [],
    });
  });

  it("lists each charge once, its hold and settle joined on lockId, and SAM steps in SAM credits", async () => {
    mocks.events.mockImplementation(async (_org, features: string[]) =>
      features.includes("sam_ai_credits")
        ? [
            event("s1", 3000, 40, {
              creditFeature: "agent",
              detail: "anthropic/claude",
            }),
          ]
        : [
            // Settle of a 23-credit hold that cost 15.
            event("e2", 2000, -8, {
              lockId: "dfs_1",
              paths: ["ai/task_post"],
            }),
            event("e1", 1000, 23, {
              lockId: "dfs_1",
              creditFeature: "ai_prompt_responses",
              projectId: "p_live",
              detail: "ChatGPT answers to 15 tracked prompts",
            }),
            // A hold released unspent nets to zero and is hidden.
            event("e3", 3000, 25, {
              lockId: "task_1",
              purpose: "task_admission",
            }),
            event("e4", 3500, -25, { lockId: "task_1" }),
            event("e5", 4000, 2, {
              creditFeature: "web_research",
              operation: "project_website_research",
            }),
          ],
    );

    const { charges } = await getOrganizationBillingUsage(
      "org_1",
      "America/New_York",
    );

    expect(charges).toEqual([
      {
        at: 4000,
        tool: "Web Research",
        project: "Workspace",
        domain: null,
        detail: "project_website_research",
        credits: 2,
        unit: "credits",
      },
      {
        at: 3000,
        tool: "SAM Agent",
        project: "Workspace",
        domain: null,
        detail: "anthropic/claude",
        credits: 40,
        unit: "SAM credits",
      },
      {
        at: 1000,
        tool: "AI Prompt Responses",
        project: "Live site",
        domain: "live.example",
        detail: "ChatGPT answers to 15 tracked prompts",
        credits: 15,
        unit: "credits",
      },
    ]);
  });
});
