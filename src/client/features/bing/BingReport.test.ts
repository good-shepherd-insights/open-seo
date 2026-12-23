// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { BingReport } from "./BingReport";

// bingQueries imports the server functions, which need the Worker runtime.
vi.mock("@/serverFunctions/bing", () => ({ getBingConnection: vi.fn() }));

it("lays out its 3 tiles in a strip that wraps, each tile growing to fill its row", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => root.render(h(BingReport, { report: null })));

  // The label itself, not its tile: a loading tile holds no other text.
  const label = [...document.querySelectorAll("div")].find(
    (el) => el.childElementCount === 0 && el.textContent === "Clicks",
  );
  const strip = label?.parentElement?.parentElement;
  expect(strip?.classList.contains("flex-wrap")).toBe(true);
  expect(
    [...(strip?.children ?? [])].map((t) => t.classList.contains("grow")),
  ).toEqual([true, true, true]);
  await act(async () => root.unmount());
});
