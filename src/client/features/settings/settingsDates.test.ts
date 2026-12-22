// @vitest-environment happy-dom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ShopifyCrawlWarning } from "@/client/features/audit/results/ShopifyCrawlWarning";
import { ApiKeySettings } from "./ApiKeySettings";
import { CrawlerAccessSettings } from "./CrawlerAccessSettings";
import { McpConnectionsSettings } from "./McpConnectionsSettings";

// Dates show the viewer's day: 00:30 UTC on Mar 1 is still Feb 28 in New York.
process.env.TZ = "America/New_York";
const NEAR_MIDNIGHT = Date.UTC(2026, 2, 1, 0, 30);
const DAY = { month: "short", day: "numeric", year: "numeric" } as const;
const viewerDay = new Date(NEAR_MIDNIGHT).toLocaleDateString(undefined, DAY);

// The page header and the credits error reach server modules; neither shows a date.
vi.mock("@/client/components/PageHeader", () => ({
  SectionHeader: ({ title }: { title: string }) => h("h2", null, title),
}));
vi.mock("@/client/features/billing/InsufficientCreditsError", () => ({
  InsufficientCreditsError: () => null,
}));
vi.mock("@/serverFunctions/mcp-connections", () => ({
  listMcpConnections: async () => [
    {
      id: "grant-1",
      clientName: "Claude",
      createdAt: NEAR_MIDNIGHT,
      organizationId: null,
    },
  ],
  revokeMcpConnection: vi.fn(),
}));
vi.mock("@/serverFunctions/crawlerAccess", () => ({
  listCrawlerCredentials: async () => [
    {
      id: "cred-1",
      projectId: "p1",
      host: "shop.example.com",
      provider: "shopify",
      createdAt: new Date(NEAR_MIDNIGHT).toISOString(),
      expiresAt: new Date(NEAR_MIDNIGHT).toISOString(),
    },
  ],
  deleteCrawlerCredential: vi.fn(),
}));
// The form, the setup check and the re-run reach server modules; none shows a date.
vi.mock("@/client/features/crawler-access/CrawlerAccessForm", () => ({
  CrawlerAccessForm: () => null,
  CrawlerAccessSetupHint: () => null,
  useCrawlerAccessNeedsSetup: () => false,
  crawlerCredentialsQueryKey: ["crawler-credentials"],
  saveCrawlerCredentialMutationKey: ["save-crawler-credential"],
}));
vi.mock("@/client/features/audit/results/useRerunAudit", () => ({
  useRerunAudit: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@/serverFunctions/audit", () => ({}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    apiKey: {
      list: async () => ({
        data: {
          apiKeys: [
            {
              id: "key-1",
              name: "CI",
              start: "os_",
              createdAt: new Date(NEAR_MIDNIGHT),
              lastRequest: new Date(NEAR_MIDNIGHT).toISOString(),
              expiresAt: null,
              metadata: null,
            },
          ],
        },
      }),
    },
  },
}));
vi.mock("@/client/features/settings/useOrganizations", () => ({
  useOrganizations: () => ({
    hasMultiple: false,
    organizationName: () => null,
  }),
}));
vi.mock("@/client/features/projects/projectQueries", () => ({
  projectsQueryOptions: () => ({
    queryKey: ["projects"],
    queryFn: async () => [],
  }),
}));

afterEach(() => {
  document.body.innerHTML = "";
});

async function mount(node: ReactNode, ready: string) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => {
    root.render(h(QueryClientProvider, { client: new QueryClient() }, node));
  });
  await vi.waitFor(() => expect(document.querySelector(ready)).not.toBeNull());
}

async function render(node: ReactNode) {
  await mount(node, "td");
  return [...document.querySelectorAll("td")].map((td) => td.textContent);
}

it("shows an MCP connection's epoch-millisecond date in the shared date format, on the viewer's day", async () => {
  expect(viewerDay).toContain("28");
  expect(await render(h(McpConnectionsSettings))).toContain(viewerDay);
});

it("shows an API key's Date and timestamp string in the shared date format, on the viewer's day", async () => {
  const cells = await render(h(ApiKeySettings));
  // Created (a Date) and Last request (an ISO string).
  expect(cells.filter((text) => text === viewerDay)).toHaveLength(2);
  expect(cells).toContain("Never");
});

it("shows a crawler signature's expiry and creation in the shared date format, on the viewer's day", async () => {
  const cells = await render(h(CrawlerAccessSettings, { projectId: "p1" }));
  // Expires (with its Expired badge) and Created.
  expect(cells.filter((text) => text?.startsWith(viewerDay))).toHaveLength(2);
});

it("says when an expired Shopify signature ran out in the shared date format, on the viewer's day", async () => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the warning reads only startUrl and config here
  const audit = {
    startUrl: "https://shop.example.com/",
    config: {},
  } as unknown as Parameters<typeof ShopifyCrawlWarning>[0]["audit"];
  await mount(h(ShopifyCrawlWarning, { projectId: "p1", audit }), "p");
  expect(document.body.textContent).toContain(`It ran out on ${viewerDay}, so`);
});
