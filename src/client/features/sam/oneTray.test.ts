// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { CardShell } from "@/client/components/CardShell";
import { samCardQuestions } from "./samCardQuestions";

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
  useLocation: (options?: { select: (l: object) => unknown }) => {
    const location = { pathname: "/p/p1", searchStr: "" };
    return options ? options.select(location) : location;
  },
  useRouter: () => ({
    history: { location: { href: "/p/p1" }, replace: vi.fn() },
  }),
  Link: () => null,
}));

const CARD = "Domain overview";
const askButton = () =>
  document.querySelector<HTMLElement>(`[aria-label="Ask about this: ${CARD}"]`);
// The ask tray carries data-sam-card; SAM's working tray is the section.
const samBoxes = () => [
  ...document.querySelectorAll(
    `[data-sam-card], section[aria-label="SAM analysis of ${CARD}"]`,
  ),
];
const click = (element: HTMLElement | null | undefined) =>
  act(async () => element?.click());

it("asking swaps the ask tray for SAM's working tray, and closing swaps back", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => {
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(CardShell, { title: "Overview", sam: CARD, children: null }),
      ),
    );
  });

  await click(askButton());
  const question = samCardQuestions(CARD)[0];
  await click(
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent === question,
    ),
  );

  expect(samBoxes().map((box) => box.tagName)).toEqual(["SECTION"]);
  expect(document.activeElement).toBe(samBoxes()[0]);
  // The run loads SAM's server module before it calls it, so the call can land
  // after act returns.
  await vi.waitFor(() =>
    expect(
      createSamSession,
      "asking starts one SAM session",
    ).toHaveBeenCalledTimes(1),
  );

  // Before the run exists, Stop closes.
  await click(
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Stop",
    ),
  );
  expect(samBoxes().map((box) => box.tagName)).toEqual(["DIV"]);
  expect(document.activeElement).toBe(askButton());
  await act(async () => root.unmount());
});
