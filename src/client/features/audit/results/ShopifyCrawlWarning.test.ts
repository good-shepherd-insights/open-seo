// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { crawlerCredentialsQueryKey } from "@/client/features/crawler-access/CrawlerAccessForm";
import { ShopifyCrawlWarning } from "./ShopifyCrawlWarning";

// Everything the card reads is put in the cache below; the server functions
// need the Worker runtime and are never reached.
vi.mock("@/serverFunctions/crawlerAccess", () => ({
  listCrawlerCredentials: vi.fn(() => new Promise(() => {})),
  saveCrawlerCredential: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/serverFunctions/audit", () => ({
  getAuditCapabilities: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/client/features/audit/results/useRerunAudit", () => ({
  useRerunAudit: () => ({ isPending: false, mutate: () => {} }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => h("a", null, children),
}));

// A store domain with no break points.
const HOST = "emergencywaterheaterrepairannapolismarylandsameday.myshopify.com";

async function render(credential: { id: string; expiresAt: string }) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["audit-capabilities", "p"], {
    canStoreCrawlerAccess: true,
  });
  client.setQueryData(crawlerCredentialsQueryKey, [
    { ...credential, host: HOST },
  ]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the card reads only these fields
  const audit = {
    id: "a",
    startUrl: `https://${HOST}/`,
    config: { crawlerCredentialId: "used" },
  } as never;
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(ShopifyCrawlWarning, { projectId: "p", audit }),
      ),
    ),
  );
  return root;
}

const hostSpan = () =>
  [...document.querySelectorAll("span")].find((el) => el.textContent === HOST);

it("wraps the store domain in the setup steps and the signature form", async () => {
  const root = await render({
    id: "used",
    expiresAt: "2020-01-01T00:00:00.000Z",
  });
  expect(hostSpan()?.closest("ol")?.className, "steps list classes").toContain(
    "wrap-anywhere",
  );
  expect(document.querySelector("form")?.className, "form classes").toContain(
    "wrap-anywhere",
  );
  await act(async () => root.unmount());
});

it.each([
  ["used", "a signed crawl Shopify still limited"],
  ["other", "a saved signature"],
])("wraps the store domain in the line for %s (%s)", async (id) => {
  const root = await render({ id, expiresAt: "2999-01-01T00:00:00.000Z" });
  expect(
    hostSpan()?.closest('[data-slot="alert-description"]')?.className,
    "alert description classes",
  ).toContain("wrap-anywhere");
  await act(async () => root.unmount());
});
