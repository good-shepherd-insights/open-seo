import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ProjectContextPage } from "./ProjectContextPage";
import { projectContextQueryKey, type ProjectContextData } from "./shared";

vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));
vi.mock("@/serverFunctions/projectContext", () => ({
  getProjectContext: vi.fn(),
  updateProjectContext: vi.fn(),
}));
vi.mock("./BrandNameSection", () => ({ BrandNameSection: () => null }));
vi.mock("./CompetitorsSection", () => ({ CompetitorsSection: () => null }));
vi.mock("./KeyPagesSection", () => ({ KeyPagesSection: () => null }));

afterEach(() => {
  vi.unstubAllEnvs();
});

it("dates research log entries in words, on the stored day", () => {
  // West of UTC whatever TZ the run has, so a date-only string read in local time would print the day before.
  vi.stubEnv("TZ", "America/New_York");
  // The pin only counts if Date follows it.
  expect(new Date(2026, 10, 22).getTimezoneOffset()).toBe(300);
  const client = new QueryClient();
  const data: ProjectContextData = {
    brandName: null,
    sections: [],
    missingSections: [],
    customSections: [],
    competitors: [],
    keyPages: [],
    researchLog: [
      {
        id: "r1",
        entryDate: "2026-11-22",
        summary: "[summary]",
        createdBy: "sam",
      },
    ],
    reportTemplates: [],
  };
  client.setQueryData(projectContextQueryKey("p"), data);

  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(ProjectContextPage, { projectId: "p" }),
    ),
  );

  expect(html).toContain("<span>November 22, 2026</span>");
  expect(html).toContain(
    'aria-label="Delete log entry from November 22, 2026"',
  );
});
