// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ActionPlanStrip } from "./ActionPlanStrip";

// The data is put in the cache below; the server functions need the Worker
// runtime and are never reached.
vi.mock("@/serverFunctions/actionPlan", () => ({
  getSavedActionPlan: () => new Promise(() => {}),
}));
vi.mock("@/serverFunctions/dashboard", () => ({
  getDashboardActivation: () => new Promise(() => {}),
  getDashboardOverview: () => new Promise(() => {}),
  getDashboardToolRuns: () => new Promise(() => {}),
}));
vi.mock("@/serverFunctions/keywords", () => ({
  getSavedKeywords: () => new Promise(() => {}),
}));
// auditReportFormat reaches IssuesView, which imports this module; nothing here calls it.
vi.mock("@/serverFunctions/audit", () => ({}));
vi.mock("./ActionPlanPage", () => ({
  actionPlanDoneQueryOptions: (projectId: string) => ({
    queryKey: ["actionPlanDone", projectId],
    queryFn: () => new Promise(() => {}),
  }),
}));
// Only the text matters here; a plain stand-in needs no router.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: unknown }) => children,
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

it("keeps the results two per row, lets a wide number take its own row, and tops each one", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(["actionPlan", "p", "saved"], null);
  client.setQueryData(["dashboardOverview", "p"], {
    audit: { pagesCrawled: 123_456_789, topIssues: [] },
  });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(ActionPlanStrip, {
          projectId: "p",
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the strip reads only isDone
          setup: { isDone: () => false } as never,
        }),
      ),
    ),
  );
  const list = document.querySelector("dl");
  expect(list?.className, "plan stats classes").toContain("flex-wrap");
  const stat = list?.firstElementChild?.className.split(" ");
  expect(stat, "stat width classes").toContain("basis-[40%]");
  // justify-end tops each stat, so numbers above labels of 2 and 3 lines line up.
  expect(stat, "stat top classes").toContain("justify-end");
  await act(async () => root.unmount());
});
