// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { useAnalyzeWithSam } from "./SamInsight";

const { createSamSession } = vi.hoisted(() => ({
  createSamSession: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/serverFunctions/sam", () => ({ createSamSession }));
vi.mock("@/client/features/sam/useSamChat", () => ({
  useSamChat: () => ({ messages: [], status: "ready", stop: vi.fn() }),
}));
vi.mock("@/client/features/sam/SamPanel", () => ({ useSamPanel: () => null }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ projectId: "p1" }),
  // Without select it returns the location, so a run, if one starts, reaches createSamSession.
  useLocation: (options?: { select: (l: object) => unknown }) => {
    const location = {
      pathname: "/p/p1",
      searchStr: "?samCard=Dashboard&samStart=1&samAsk=Why",
    };
    return options ? options.select(location) : location;
  },
  useRouter: () => ({
    history: { location: { href: "/p/p1" }, replace: vi.fn() },
  }),
  Link: () => null,
}));

function Card() {
  return useAnalyzeWithSam("Dashboard").insight;
}

it("a checkout return link offers SAM's question and never starts a run", async () => {
  // React reads this to allow act() outside a test renderer.
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => {
    root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Card)));
  });
  // A run would call createSamSession only after loading SAM's server module.
  // Load it here first, so a run that wrongly started has had its chance to
  // call before the check.
  await act(async () => {
    await import("@/serverFunctions/sam");
  });
  expect(
    createSamSession,
    "a return link never starts a billed run",
  ).not.toHaveBeenCalled();
  const buttons = [...document.querySelectorAll("button")];
  expect(buttons.map((b) => b.textContent)).toContain("Ask SAM");
  await act(async () => root.unmount());
});
