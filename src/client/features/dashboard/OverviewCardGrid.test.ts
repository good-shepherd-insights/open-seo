// @vitest-environment happy-dom
import { act, createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { OverviewCardGrid } from "./OverviewCardGrid";

const order = vi.hoisted(() => ({ resolve: (_: unknown) => {} }));
vi.mock("@/serverFunctions/dashboard", () => ({
  getOverviewCardOrder: () =>
    new Promise((resolve) => {
      order.resolve = resolve;
    }),
  saveOverviewCardOrder: vi.fn(),
}));

// A card holding open state, as SAM's tray does.
function Toggle() {
  const [open, setOpen] = useState(false);
  return h(
    "button",
    { onClick: () => setOpen(true) },
    open ? "open" : "closed",
  );
}

const toggle = () =>
  document.querySelector<HTMLElement>("button:not([aria-label])");

it("keeps what is open in a card when the saved order arrives", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => {
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(OverviewCardGrid, {
          projectId: "p1",
          cards: [{ key: "domainOverview", node: h(Toggle) }],
        }),
      ),
    );
  });
  await act(async () => toggle()?.click());
  await act(async () => order.resolve(["domainOverview"]));
  // React Query hands the saved order to the page on a later timer tick; the
  // grid stops being busy once it is on screen.
  await vi.waitFor(() =>
    expect(
      document.querySelector('[aria-busy="false"]'),
      "the saved order is on screen",
    ).not.toBeNull(),
  );
  expect(toggle()?.textContent, "the card stays open").toBe("open");
  await act(async () => root.unmount());
});
