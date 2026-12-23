// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type * as AuthMode from "@/lib/auth-mode";
import { AddWebsiteModal } from "./AddWebsiteModal";

// The hosted label is the one under test.
vi.mock("@/lib/auth-mode", async (importOriginal) => ({
  ...(await importOriginal<typeof AuthMode>()),
  isHostedClientAuthMode: () => true,
}));
// The reads are put in the cache below; the server functions need the Worker
// runtime and are never reached.
vi.mock("@/client/features/projects/projectQueries", () => ({
  projectsQueryOptions: () => ({
    queryKey: ["projects"],
    queryFn: () => new Promise(() => {}),
  }),
}));
vi.mock("@/client/features/keywords/page/KeywordSuggestions", () => ({
  keywordSuggestionsQueryOptions: () => ({
    queryKey: ["keywordSuggestions"],
    queryFn: () => new Promise(() => {}),
  }),
}));
vi.mock("@/client/features/keywords/hooks/useKeywordArea", () => ({
  useKeywordArea: () => ({ isPending: false, data: undefined }),
}));
vi.mock("@/client/features/projects/contextSuggestions", () => ({
  useKeywordSuggestions: () => ["plumber annapolis", "water heater repair"],
}));
vi.mock("./useSaveConfigMutations", () => ({
  useSaveConfigMutations: () => ({ createMutation: {} }),
}));
vi.mock("@/serverFunctions/rank-tracking", () => ({}));
// No flag is under test; the stand-in skips loading every flag svg.
vi.mock("@/client/components/CountryFlag", () => ({ CountryFlag: () => null }));
vi.mock("@/serverFunctions/serp-locations", () => ({
  searchSerpLocations: vi.fn(() => new Promise(() => {})),
  prewarmSerpLocations: vi.fn(() => new Promise(() => {})),
}));

it("keeps the Track label one run of text, so a narrow button breaks it like a sentence", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(
    ["projects"],
    [
      {
        id: "p",
        domain: "example.com",
        locationCode: 2840,
        languageCode: "en",
      },
    ],
  );
  client.setQueryData(["keywordSuggestions"], []);
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(AddWebsiteModal, {
          projectId: "p",
          onClose: () => {},
          onSaved: () => {},
        }),
      ),
    ),
  );
  const track = document.querySelector("button[type=submit]");
  const label = track?.firstElementChild;
  // One element holding the whole label, note included.
  expect(track?.childElementCount, "track label run").toBe(1);
  expect(label?.textContent, "track label run").toMatch(
    /^Track 2 keywords· up to [\d,]+ credits a check$/,
  );
  // The cost phrase moves to the next line whole, never split.
  const cost = [...(label?.querySelectorAll("span") ?? [])].find((span) =>
    /^up to [\d,]+ credits a check$/.test(span.textContent ?? ""),
  );
  expect(cost?.className.split(" "), "track cost phrase").toContain(
    "inline-block",
  );
  await act(async () => root.unmount());
});
