import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { GoogleConnectionCard } from "@/client/features/integrations/GoogleConnectionCard";
import type { GooglePickerAccount } from "./GooglePropertyPicker";
import { SearchConsoleOnboardingStep } from "@/client/features/onboarding/SearchConsoleOnboardingStep";

vi.mock("@/serverFunctions/gsc", () => ({
  getGscConnection: vi.fn(),
  listGscSites: vi.fn(),
  setGscSite: vi.fn(),
  disconnectGsc: vi.fn(),
}));
vi.mock("@/serverFunctions/ga4", () => ({
  getGa4Connection: vi.fn(),
  listGa4Properties: vi.fn(),
  setGa4Property: vi.fn(),
  disconnectGa4: vi.fn(),
}));
vi.mock("@/serverFunctions/projects", () => ({ getProjects: vi.fn() }));
// The cards' "Analyze with SAM" needs the router; these tests render without one.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));
vi.mock("@/serverFunctions/googleAccounts", () => ({
  getGoogleAccountRemovalImpact: vi.fn(),
  removeGoogleAccount: vi.fn(),
}));
vi.mock("@/client/features/integrations/startGoogleLink", () => ({
  startGoogleLink: vi.fn(),
  useGoogleLinkPending: () => false,
}));
vi.mock("@/client/features/integrations/googleLinkError", () => ({
  getGoogleLinkError: () => null,
  clearGoogleLinkError: vi.fn(),
  reportGoogleLinkErrorOnce: vi.fn(),
}));
vi.mock("@/client/lib/posthog", () => ({ captureClientEvent: vi.fn() }));

function renderSetup(
  surface: "gsc" | "ga4" | "onboarding",
  hasGrant: boolean,
  connected = false,
  canManage = true,
  {
    connectionError,
    accounts,
    requiresReconnect = false,
    rechecking = false,
    teammate = false,
  }: {
    connectionError?: "initial" | "refetch";
    accounts?: GooglePickerAccount[];
    requiresReconnect?: boolean;
    rechecking?: boolean;
    /** The grant is another member's. */
    teammate?: boolean;
  } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
  client.setQueryData(["projects"], [{ id: "project-a" }]);
  const provider = surface === "ga4" ? "ga4" : "gsc";
  client.setQueryData([`${provider}Connection`, "project-a"], {
    connected,
    requiresReconnect,
    connectedByCurrentUser: !teammate,
    connectedByEmail: teammate ? "owner@example.com" : null,
    currentUserHasGrant: hasGrant,
    canManage,
    googleOAuthConfigured: true,
    property: "https://example.com/",
  });
  if (accounts) {
    client.setQueryData(
      [provider === "gsc" ? "gscSites" : "ga4Properties", "project-a"],
      { accounts },
    );
  }
  // The card re-reads the status on mount; unless `rechecking`, the cached
  // status already came from that re-read.
  client
    .getQueryCache()
    .find({ queryKey: [`${provider}Connection`, "project-a"] })
    ?.setState({ dataUpdatedAt: rechecking ? 0 : Date.now() + 60_000 });
  if (connectionError) {
    client
      .getQueryCache()
      .find({
        queryKey: [`${provider}Connection`, "project-a"],
      })
      ?.setState({
        status: "error",
        error: new Error("Connection check failed"),
        ...(connectionError === "initial" ? { data: undefined } : {}),
      });
  }
  const component =
    surface === "onboarding"
      ? createElement(SearchConsoleOnboardingStep, {
          onNext: vi.fn(),
          onBack: vi.fn(),
          onSkip: vi.fn(),
        })
      : createElement(GoogleConnectionCard, {
          provider,
          projectId: "project-a",
        });
  const html = renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, component),
  );
  client.clear();
  return html;
}

describe.each(["gsc", "ga4", "onboarding"] as const)(
  "%s setup from persisted authorization",
  (surface) => {
    it("opens property selection without a browser resume flag after authorization", () => {
      const html = renderSetup(surface, true);
      expect(html).toContain("Choose property");
      expect(html).toContain("Add Google account");
      expect(html).not.toContain("Connect with Google");
    });
  },
);

it.each(["gsc", "ga4"] as const)(
  "does not automatically open property editing for a %s viewer",
  (surface) => {
    const html = renderSetup(surface, true, false, false);
    expect(html).not.toContain("Choose property");
    expect(html).not.toContain("Save property");
    expect(html).toContain("Manage Google accounts");
  },
);

describe("expired connection", () => {
  it.each([
    ["gsc", "Search Console"],
    ["ga4", "Google Analytics"],
  ] as const)(
    "asks to reconnect %s and keeps the property",
    (surface, name) => {
      const html = renderSetup(surface, true, true, true, {
        requiresReconnect: true,
      });
      expect(html).toContain(`The ${name} connection expired`);
      expect(html).toContain("Reconnect to load your data.");
      expect(html).toMatch(/>Reconnect<\/button>/);
      expect(html).toContain("Reconnect needed");
      expect(html).not.toContain(">Connected<");
      expect(html).toContain("https://example.com/");
    },
  );

  it("shows a working connection as connected", () => {
    const html = renderSetup("gsc", true, true);
    expect(html).toContain("Connected");
    expect(html).not.toContain("connection expired");
  });

  it("holds a cached Connected while the status is re-read", () => {
    const html = renderSetup("gsc", true, true, true, { rechecking: true });
    expect(html).toContain("Loading connection");
    expect(html).not.toContain("Connected");
    const expired = renderSetup("gsc", true, true, true, {
      rechecking: true,
      requiresReconnect: true,
    });
    expect(expired).toContain("connection expired");
  });

  it("leaves the reconnect to someone who can manage connections", () => {
    const html = renderSetup("gsc", true, true, false, {
      requiresReconnect: true,
    });
    expect(html).toContain("connection expired");
    expect(html).not.toMatch(/>Reconnect<\/button>/);
    expect(html).not.toContain("use Change");
  });

  it("asks a teammate to get the owner to reconnect, or change it", () => {
    const html = renderSetup("gsc", true, true, true, {
      requiresReconnect: true,
      teammate: true,
    });
    expect(html).toContain("The Search Console connection expired");
    expect(html).toContain(
      "Ask owner@example.com to reconnect it, or use Change to connect your own account.",
    );
    expect(html).not.toMatch(/>Reconnect<\/button>/);
    expect(html).toContain("Change property or account");
  });
});

describe("onboarding connection actions", () => {
  it("keeps cached property setup and a single footer after a failed refetch", () => {
    const html = renderSetup("onboarding", true, false, true, {
      connectionError: "refetch",
    });
    expect(html).toContain("Choose property");
    expect(html).not.toContain("check your Google connection.");
    expect(html.match(/Save and continue/g)).toHaveLength(1);
    expect(html.match(/Skip for now/g)).toHaveLength(1);
    expect(html.match(/ Back<\/button>/g)).toHaveLength(1);
  });

  it("keeps a saved connection usable after a failed refetch", () => {
    const html = renderSetup("onboarding", true, true, true, {
      connectionError: "refetch",
    });
    expect(html).toContain("https://example.com/");
    expect(html).toMatch(/>Continue[ <]/);
    expect(html).not.toContain("Save and continue");
  });

  it("offers retry and disables saving when the initial connection check fails", () => {
    const html = renderSetup("onboarding", false, false, true, {
      connectionError: "initial",
    });
    expect(html).toContain("Couldn&#x27;t check your Google connection.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Choose property");
    expect(html).toMatch(/disabled=""[^>]*>Save and continue/);
  });
});

describe("Search Console website setup guidance", () => {
  const emptyAccount = {
    accountId: "account-a",
    email: "owner@example.com",
    requiresReconnect: false,
    properties: [],
  };

  it.each(["gsc", "onboarding"] as const)(
    "explains empty accounts without opening the %s picker",
    (surface) => {
      const html = renderSetup(surface, true, false, true, {
        accounts: [emptyAccount],
      });
      expect(html).toContain("We couldn’t find your website");
      expect(html).toContain("owner@example.com");
      expect(html).not.toContain("Choose property");
      expect(html).not.toContain("openseo.so");
      expect(html).toContain("Refresh");
      expect(html).toContain("Use a different Google account");
      if (surface === "onboarding") expect(html).toContain("Skip for now");
    },
  );

  it.each([
    { requiresReconnect: true },
    { unavailable: true },
    {
      properties: [
        { id: "https://example.com/", name: "example.com", selectable: true },
      ],
    },
  ])(
    "does not mistake expired, failed, or populated accounts for a new website",
    (patch) => {
      const html = renderSetup("gsc", true, false, true, {
        accounts: [{ ...emptyAccount, ...patch }],
      });
      expect(html).toContain("Choose property");
      expect(html).not.toContain("We couldn’t find your website");
    },
  );
});
