// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { IndexNowSection } from "./IndexNowSection";

const KEY = "0123456789abcdef0123456789abcdef";
const DOMAIN = "openseo.so";

// The server functions need the Worker runtime: the setup comes from here and
// the key file check never answers.
const server = vi.hoisted(() => ({
  setup: { domain: "openseo.so", key: null as string | null },
  canManage: true,
  createIndexNowKey: vi.fn(),
}));
vi.mock("@/serverFunctions/indexnow", () => ({
  getIndexNowSetup: async () => server.setup,
  createIndexNowKey: server.createIndexNowKey,
  checkIndexNowKeyFiles: () => new Promise(() => {}),
  getIndexNowHistory: async () => ({ rows: [] }),
  submitIndexNowUrls: vi.fn(),
}));
vi.mock("@/serverFunctions/googleWrites", () => ({
  startGoogleWriteGrant: vi.fn(),
}));
vi.mock("@/client/features/team/organizationQueries", () => ({
  useOrgPermission: () => server.canManage,
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

const downloads: string[] = [];
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.assign(URL, {
    createObjectURL: () => "blob:key",
    revokeObjectURL: () => {},
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  downloads.length = 0;
  document.body.innerHTML = "";
  server.setup = { domain: DOMAIN, key: null };
  server.canManage = true;
});

async function render() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["indexnow-setup", "p"], server.setup);
  client.setQueryData(["indexnow-history", "p"], { rows: [] });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(IndexNowSection, { projectId: "p" }),
      ),
    ),
  );
}
const buttons = () => [...document.querySelectorAll("button")];
const click = () => act(async () => buttons()[0]?.click());
// React Query hands a mutation's result to the page on a later timer tick, so
// a test waits for what the person sees before it reads anything else.
const waitFor = (selector: string, message: string) =>
  vi.waitFor(() =>
    expect(document.querySelector(selector), message).not.toBeNull(),
  );

it("offers one key file download to everyone; the first click creates the key and shows the steps", async () => {
  server.createIndexNowKey.mockImplementation(async () => {
    server.setup = { domain: DOMAIN, key: KEY };
    return server.setup;
  });
  await render();

  expect(
    document.querySelector("[role=radiogroup]"),
    "no builder picker on the first visit",
  ).toBeNull();
  expect(
    buttons().map((b) => b.textContent),
    "first visit shows only Download key file",
  ).toEqual(["Download key file"]);

  await click();
  await waitFor("ol > li", "the key file steps show after the download");

  expect(
    server.createIndexNowKey,
    "first download creates the key",
  ).toHaveBeenCalledWith({ data: { projectId: "p" } });
  expect(downloads, "first download saves the new key file").toEqual([
    `${KEY}.txt`,
  ]);
  expect(
    [...document.querySelectorAll("ol > li")].map((li) => li.textContent),
    "after the download the three key file steps show",
  ).toEqual([
    `1Download your key file.Download key file${KEY}.txt`,
    "2Upload it to the top folder of your site, the same place as your home page. Don’t rename it or change what’s inside.",
    `3Check that it opens at this address: https://${DOMAIN}/${KEY}.txt`,
  ]);
});

it("a failed key creation downloads nothing, shows the error and lets the person try again", async () => {
  server.createIndexNowKey.mockRejectedValue(new Error("boom"));
  await render();

  await click();
  await waitFor("[role=alert]", "a failed creation shows an error");

  expect(downloads, "a failed creation downloads nothing").toEqual([]);
  expect(
    document.querySelector("[role=alert]")?.textContent,
    "a failed creation shows an error",
  ).toBeTruthy();
  expect(buttons()[0]?.disabled, "the button works again after a failure").toBe(
    false,
  );
  await click();
  await vi.waitFor(() =>
    expect(
      server.createIndexNowKey,
      "a second try calls the server again",
    ).toHaveBeenCalledTimes(2),
  );
});

it("someone who can't manage integrations sees the hint in the tray instead of the button", async () => {
  server.canManage = false;
  await render();
  const hints = [...document.querySelectorAll("p")].filter(
    (p) =>
      p.textContent ===
      "Ask an organization owner or admin to set up IndexNow for this project.",
  );

  expect(buttons(), "without permission there is no download button").toEqual(
    [],
  );
  expect(hints.length, "the permission hint shows once").toBe(1);
  // KeyFileBox: tray > header > title row > h3.
  const tray = [...document.querySelectorAll("h3")].find(
    (el) => el.textContent === "Add your key file",
  )?.parentElement?.parentElement?.parentElement;
  expect(
    tray?.contains(hints[0] ?? null),
    "the permission hint sits in the key file tray",
  ).toBe(true);
});
