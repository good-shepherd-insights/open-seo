// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { BingView } from "./BingView";

// The data is put in the cache below; the server functions need the Worker
// runtime and are never reached.
vi.mock("@/serverFunctions/bing", () => ({
  getBingConnection: vi.fn(() => new Promise(() => {})),
  getBingReport: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/serverFunctions/searchPerformance", () => ({
  getSearchPerformanceReport: vi.fn(() => new Promise(() => {})),
}));
// Only the text matters here; a plain stand-in needs no router.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: unknown }) => children,
  // PageHeader builds BackLink with createLink when it loads.
  createLink: (component: unknown) => component,
}));
// No SAM: the header's tray is not under test.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

it("keeps Google and Bing totals two up while they fit, and lets a wide number drop to its own row", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(["bingConnection", "p"], {
    siteUrl: "https://www.example.com/",
  });
  client.setQueryData(["bingReport", "p"], {
    status: "ok",
    data: { summary: { clicks: 123_456_789, impressions: 987_654_321 } },
  });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(BingView, { projectId: "p", engine: "both", engineSwitch: null }),
      ),
    ),
  );
  const value = [...document.querySelectorAll("div")].find(
    (el) => el.childElementCount === 0 && el.textContent === "123,456,789",
  );
  const row = value?.parentElement?.parentElement;
  expect(row?.className, "totals classes").toContain("flex-wrap");
  expect(
    [...(row?.children ?? [])].map((item) => item.className),
    "totals classes",
  ).toEqual(["flex-1", "flex-1"]);
  await act(async () => root.unmount());
});
