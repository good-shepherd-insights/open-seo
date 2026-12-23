// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { PageHeader } from "./PageHeader";

// No SAM: the header's tray is not under test.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

it("lets a long unbroken title wrap anywhere instead of widening the page", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(h(PageHeader, { title: "www.a-long-unbroken-host-name.com" })),
  );
  expect(document.querySelector("h1")?.className, "heading class").toContain(
    "wrap-anywhere",
  );
  act(() => root.unmount());
});
