// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { aiVisibilityKey } from "./shared";
import { SuggestedCompetitors } from "./SuggestedCompetitors";

// The sources are put in the cache below; the server functions need the
// Worker runtime and are never reached.
vi.mock("@/serverFunctions/ai-visibility", () => ({
  getAiVisibilitySources: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/serverFunctions/projectContext", () => ({
  updateProjectContext: vi.fn(),
}));

const DOMAIN = "a-long-unbroken-competitor-domain-name.com";

it("lets a long competitor domain wrap beside Add, with its icon on the first line and its count under it on phones", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData([...aiVisibilityKey("p"), "sources", "suggested", "r"], {
    rows: [{ key: "k", domain: DOMAIN, answerCount: 3 }],
  });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(SuggestedCompetitors, {
          projectId: "p",
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the list reads only brands
          state: { brands: [] } as never,
          runId: "r",
        }),
      ),
    ),
  );
  const row = [...document.querySelectorAll("span")].find((el) =>
    [...el.childNodes].some(
      (n) => n.nodeType === 3 && n.textContent === DOMAIN,
    ),
  );
  const classes = [...(row?.classList ?? [])];
  expect(classes, "domain classes").toContain("min-w-0");
  expect(classes, "domain classes").toContain("wrap-anywhere");
  expect(
    row?.parentElement?.querySelector("img")?.parentElement?.className,
    "icon box classes",
  ).toContain("h-lh");
  const count = row?.querySelector("span")?.className ?? "";
  expect(count, "count classes").toContain("block");
  expect(count, "count classes").toContain("sm:inline");
  expect(count, "count classes").toContain("sm:ml-4");
  await act(async () => root.unmount());
});
