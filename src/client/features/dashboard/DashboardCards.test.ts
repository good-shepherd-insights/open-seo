import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AuditStatus } from "@/shared/audit-status";
import { AuditHealthCard } from "./DashboardCards";

// The card's frame, SAM and the Google card reach server code; the issue table needs none of it.
vi.mock("@/serverFunctions/searchPerformance", () => ({}));
vi.mock("@/serverFunctions/audit", () => ({}));
vi.mock("@/client/features/integrations/GoogleConnectionCard", () => ({}));
vi.mock("@/client/components/CardShell", () => ({
  CardShell: ({ children }: { children?: ReactNode }) =>
    h("div", null, children),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => h("a", null, children),
}));

it("writes a site health issue's page count with thousands separators", () => {
  const markup = renderToStaticMarkup(
    h(
      QueryClientProvider,
      { client: new QueryClient() },
      h(AuditHealthCard, {
        projectId: "p1",
        audit: {
          id: "a1",
          status: AuditStatus.Completed,
          pagesCrawled: 10,
          pagesTotal: 10,
          currentPhase: null,
          lighthouseCompleted: 0,
          lighthouseFailed: 0,
          lighthouseTotal: 0,
          startedAt: "2026-12-01 12:00:00",
          startUrl: "https://example.com",
          topIssues: [
            {
              issueType: "missing-meta-description",
              severity: "critical",
              count: 1234567,
            },
          ],
        },
      }),
    ),
  );

  // Once in the phone list, once in the column.
  expect(markup.split("1,234,567"), "page count with separators").toHaveLength(
    3,
  );
});
