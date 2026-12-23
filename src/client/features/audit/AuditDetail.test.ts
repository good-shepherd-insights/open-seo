// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { AuditDetail } from "./AuditDetail";

// The status and crawl list are put in the cache below; the server functions
// need the Worker runtime and are never reached.
vi.mock("@/serverFunctions/audit", () => ({
  getAuditStatus: vi.fn(() => new Promise(() => {})),
  getCrawlProgress: vi.fn(() => new Promise(() => {})),
  getAuditSummary: vi.fn(() => new Promise(() => {})),
  getAuditCapabilities: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@/client/design/audit/AuditReport", () => ({
  AuditReport: () => null,
}));

const HOST = "www.example-host-with-a-long-unbroken-name.com";
const PATH = "/services/a-long-unbroken-path";
const TITLE = "A long page title";
const leaf = (text: string) =>
  [...document.querySelectorAll("span")].find(
    (el) => el.childElementCount === 0 && el.textContent === text,
  );

it("shows a running audit's counts with separators and each crawled page's address and title in full", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["audit-status", "p", "a"], {
    id: "a",
    startUrl: `https://${HOST}/`,
    status: "running",
    pagesCrawled: 123_456,
    pagesTotal: 987_654,
    lighthouseTotal: 0,
    lighthouseCompleted: 0,
    lighthouseFailed: 0,
    currentPhase: "crawling",
    startedAt: "2026-12-21T15:00:00.000Z",
  });
  client.setQueryData(
    ["audit-crawl-progress", "p", "a"],
    [
      {
        url: `https://${HOST}${PATH}`,
        statusCode: 200,
        title: TITLE,
        crawledAt: 0,
      },
    ],
  );
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(AuditDetail, {
          projectId: "p",
          auditId: "a",
          tab: "overview",
          onBack: () => {},
          onTabChange: () => {},
          onOpenPage: () => {},
          onClosePage: () => {},
        }),
      ),
    ),
  );

  expect(document.body.textContent).toContain("123,456 / 987,654 pages");
  expect(document.querySelector("h1")?.className, "heading class").toContain(
    "wrap-anywhere",
  );
  for (const [what, span] of [
    ["address", leaf(PATH)],
    ["title", leaf(TITLE)],
  ] as const) {
    expect(span, what).toBeDefined();
    expect(
      [...(span?.classList ?? [])].filter((c) => /truncate|hidden/.test(c)),
      `${what} classes that cut or hide it`,
    ).toEqual([]);
  }
  // The row around the address: its badge lines up with the first line.
  const row = leaf(PATH)?.parentElement?.parentElement;
  expect(row?.className.split(" "), "crawled row classes").toContain(
    "items-baseline",
  );
  act(() => root.unmount());
});
