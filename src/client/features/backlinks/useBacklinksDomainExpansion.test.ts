// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import {
  useBacklinksDomainExpansion,
  type BacklinksDomainExpansion,
} from "./useBacklinksDomainExpansion";
import type { BacklinksSearchState } from "./backlinksPageTypes";

const { getBacklinksRows } = vi.hoisted(() => ({
  getBacklinksRows: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/serverFunctions/backlinks", () => ({ getBacklinksRows }));

it("expanding a referring domain lists its saved links and calls no server", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const client = new QueryClient();
  const link = { domainFrom: "a.com", rank: 7, spamScore: 0 };
  client.setQueryData(["backlinksRows", "p1", "domain", "example.com"], {
    rows: [link, { ...link, domainFrom: "b.com" }],
  });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the hook reads
  const searchState = {
    target: "example.com",
    scope: "domain",
    includeSpam: false,
  } as BacklinksSearchState;
  let expansion: BacklinksDomainExpansion | undefined;
  function Probe() {
    expansion = useBacklinksDomainExpansion({ projectId: "p1", searchState });
    return null;
  }
  const root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(h(QueryClientProvider, { client }, h(Probe)));
  });
  await act(async () => expansion?.toggleDomain("a.com"));

  expect(expansion?.entriesByDomain["a.com"]).toEqual({
    status: "ready",
    rows: [link],
  });
  expect(getBacklinksRows).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});
