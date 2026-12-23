// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { RankTrackingDomainList } from "./RankTrackingDomainList";

// The row link and the SAM button need the router; neither plays a part here.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    className,
    children,
  }: {
    className?: string;
    children?: ReactNode;
  }) => h("a", { className }, children),
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));
vi.mock("./ScheduledChecksPausedAlert", () => ({
  ScheduledChecksPausedAlert: () => null,
}));
vi.mock("@/serverFunctions/rank-tracking", () => ({
  getRankTrackingConfigSummaries: vi.fn(),
  updateRankTrackingConfig: vi.fn(),
}));

it("puts the keyword count in a row's subtitle on phones", () => {
  const client = new QueryClient();
  client.setQueryData(
    ["rankTrackingConfigSummaries", "p1"],
    [
      {
        id: "c1",
        domain: "example.com",
        locationCode: 2840,
        locationName: null,
        languageCode: "en",
        devices: "desktop",
        scheduleInterval: "weekly",
        nextCheckAt: "2026-12-28 15:00:00",
        lastRunCompletedAt: null,
        lastRunIncomplete: false,
        lastSkipReason: null,
        keywordCount: 1234,
      },
    ],
  );
  document.body.innerHTML = renderToStaticMarkup(
    h(
      QueryClientProvider,
      { client },
      h(RankTrackingDomainList, {
        projectId: "p1",
        search: {},
        onSearchChange: () => {},
        onAddDomain: () => {},
      }),
    ),
  );
  const count = [...document.querySelectorAll("p span")].find((span) =>
    span.textContent?.includes("keywords"),
  );
  expect(count?.className.split(" "), "phone count classes").toContain(
    "sm:hidden",
  );
  expect(count?.textContent?.replace(/\s+/g, " "), "phone count text").toBe(
    " · 1,234 keywords",
  );
  const column = [...document.querySelectorAll("p")].find(
    (p) => p.textContent === "Keywords",
  )?.nextElementSibling;
  expect(column?.textContent?.trim(), "column count text").toBe("1,234");
  // The subtitle wraps, but never between the next check's time and its AM/PM.
  const next = count?.parentElement?.textContent?.split("Next: ")[1];
  expect(next, "next check time").toMatch(/\d/);
  expect(next, "next check time keeps its AM/PM").not.toMatch(/\d (?=\S+$)/);
});
