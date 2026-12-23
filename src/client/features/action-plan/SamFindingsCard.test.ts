// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { actionPlanFindingsKey } from "@/client/features/sam/useAddToActionPlan";
import { SamFindingsCard } from "./SamFindingsCard";

// The findings are put in the cache below; the server functions need the
// Worker runtime and are never reached.
vi.mock("@/serverFunctions/actionPlan", () => ({
  getActionPlanFindings: vi.fn(() => new Promise(() => {})),
  removeSamFindingFromActionPlan: vi.fn(),
  setSamFindingDone: vi.fn(),
}));
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null, ask: () => {} }),
}));

const TEXT = "Clicks fell after the a-long-unbroken-page-address page changed.";

it("wraps a finding's long words inside its column", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const client = new QueryClient();
  client.setQueryData(actionPlanFindingsKey("p"), [
    { id: "f", card: "Card", text: TEXT, doneAt: null },
  ]);
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(SamFindingsCard, { projectId: "p" }),
      ),
    ),
  );
  const text = [...document.querySelectorAll("p")].find(
    (el) => el.textContent === TEXT,
  );
  expect(text?.parentElement?.className, "finding column classes").toContain(
    "wrap-anywhere",
  );
  await act(async () => root.unmount());
});
