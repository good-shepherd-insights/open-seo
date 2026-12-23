// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { CitationsTab } from "./CitationsTab";

// The table's "Ask about this" needs SAM's server functions; this test renders
// without them (as BrandLookupResults.test.ts does).
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: (props: object) => h("a", props),
}));
vi.mock("@/serverFunctions/ai-visibility", () => ({
  getAiVisibilitySources: async () => ({
    runId: "r",
    nextCursor: null,
    rows: [
      {
        key: "k",
        url: "https://example.com/water-heater-replacement",
        domain: "example.com",
        title: "Water heater replacement",
        ownership: "competitor",
        answerCount: 123456,
        promptCount: 2,
        promptIds: [],
        engines: [{ engine: "chatgpt", answerCount: 3 }],
        observationIds: [],
        truncated: false,
      },
    ],
  }),
}));

const toggles = () => [
  ...document.querySelectorAll<HTMLButtonElement>(
    'tbody button[aria-label^="Show prompts that cited"]',
  ),
];
const expanded = () => toggles().map((b) => b.getAttribute("aria-expanded"));

it("stacks the counts under the cited page below lg", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(CitationsTab, {
          projectId: "p",
          runId: "r",
          collecting: false,
          state: {
            configured: true,
            tracker: null,
            topics: [],
            prompts: [],
            brands: [],
            engines: ["chatgpt"],
            capabilities: [],
            recentRuns: [],
            providerConfigured: true,
          },
        }),
      ),
    ),
  );
  // The rows arrive after the (mocked) sources read resolves.
  await vi.waitFor(() =>
    expect(document.querySelector("tbody tr"), "source row").not.toBeNull(),
  );
  for (const name of ["Ownership", "Answers", "Prompts", "Engines"]) {
    const th = [...document.querySelectorAll("th")].find(
      (el) => el.textContent === name,
    );
    expect(th?.className, `${name} column hides below lg`).toContain(
      STACK.lg.column,
    );
  }
  const list = document.querySelector("tbody dl");
  expect(list?.className, "stacked list shows below lg").toBe(STACK.lg.list);
  const link = document.querySelector("tbody td a");
  const address = [...document.querySelectorAll("tbody td p")].find(
    (p) => p.textContent === "example.com",
  );
  expect(
    !!address && !!link?.parentElement?.contains(address),
    "address sits in the title's column",
  ).toBe(true);
  expect(
    toggles()[0]?.parentElement?.previousElementSibling === link?.parentElement,
    "toggle sits beside the title column",
  ).toBe(true);
  // The hidden cells after it take last:pr-4 from the cell still showing.
  expect(
    document.querySelector("tbody td")?.className,
    "first cell keeps the right inset below lg",
  ).toContain(STACK.lg.inset);
  expect(
    [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
    "stacked labels",
  ).toEqual(["Ownership", "Answers", "Prompts", "Engines"]);
  expect(list?.textContent, "stacked ownership").toContain("Competitor");
  expect(list?.textContent, "stacked answer count").toContain("123,456");
  // Two toggles per row, one per width: the first cell's hides from lg, the
  // arrow column's below lg. One click must toggle once (it bubbles to the row).
  expect(
    toggles().length,
    "a toggle in the first cell and the arrow column",
  ).toBe(2);
  expect(
    toggles()[0].parentElement?.className,
    "first-cell toggle hides from lg",
  ).toContain("lg:hidden");
  expect(
    toggles()[1].closest("td")?.className,
    "arrow-column toggle hides below lg",
  ).toContain(STACK.lg.column);
  await act(async () => toggles()[0].click());
  expect(expanded(), "one click opens the row").toEqual(["true", "true"]);
  await act(async () => toggles()[0].click());
  expect(expanded(), "a second click closes it").toEqual(["false", "false"]);
  await act(async () => root.unmount());
});
