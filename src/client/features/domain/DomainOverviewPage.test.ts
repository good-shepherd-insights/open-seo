// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DomainOverviewPage } from "./DomainOverviewPage";
import { getDomainRouteState } from "./domainRouteState";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children?: ReactNode; to?: string }) =>
    h("a", { href: to ?? "#" }, children),
  createLink: (component: unknown) => component,
  useLocation: () => ({ pathname: "/" }),
  useParams: () => ({}),
}));
// The server functions need the Worker runtime; only the overview answers.
vi.mock("@/serverFunctions/domain", () => ({
  getDomainOverview: vi.fn(() =>
    Promise.resolve({
      domain: "example.com",
      scope: "subdomains",
      displayTarget: "example.com",
      organicTraffic: 1,
      organicKeywords: 1,
      hasData: true,
      fetchedAt: "2026-12-20T14:00:00.000Z",
    }),
  ),
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));
vi.mock("@/client/features/search-tabs/SearchTabStrip", () => ({
  SearchTabStrip: () => null,
}));
vi.mock("@/client/features/projects/SuggestedSites", () => ({
  SuggestedSites: () => null,
}));
vi.mock("@/client/features/domain/components/KeywordsTab", () => ({
  KeywordsTab: () => null,
}));
vi.mock("@/client/features/domain/components/PagesTab", () => ({
  PagesTab: () => null,
}));

it("lets the result header's actions wrap onto a second line on a phone, 8px apart", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(DomainOverviewPage, {
          projectId: "p",
          routeState: getDomainRouteState({ domain: "example.com" }),
          navigate: () => {},
          onShowRecentSearches: () => {},
        }),
      ),
    ),
  );
  await vi.waitFor(() => {
    const report = [...document.querySelectorAll("a")].find(
      (a) => a.textContent === "Report",
    );
    const row = report?.parentElement?.classList;
    expect(row, "the actions wrap").toContain("flex-wrap");
    // 8px between the actions, so the SAM button and Report read as two controls.
    expect(row, "8px between the actions").toContain("gap-2");
  });
});
