// @vitest-environment happy-dom
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { HELP_FOCUS, HelpLabel } from "./HelpLabel";
import { SortableHeader } from "./table/SortableHeader";

let root: Root | undefined;

async function mount(element: ReactElement) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // Unmount the last test's tree first: its open tooltip is portalled into body.
  await act(async () => root?.unmount());
  document.body.innerHTML = "";
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root?.render(element));
  return container;
}

async function sortHeader(toggle: () => void) {
  return mount(
    h(SortableHeader, {
      column: {
        getIsSorted: () => false as const,
        getToggleSortingHandler: () => toggle,
      },
      label: "CPC",
      helpText: "Cost per click in USD.",
    }),
  );
}

it("reaches the help from the keyboard", async () => {
  const container = await mount(
    h(HelpLabel, { label: "Query", helpText: "A sampled prompt." }),
  );
  const trigger = container.querySelector("button");
  expect(trigger?.tabIndex, "plain help trigger is focusable").toBe(0);
  expect(
    trigger?.className,
    "plain help trigger has the focus frame",
  ).toContain(HELP_FOCUS);
});

it("opens a sort header's help on focus and links it", async () => {
  const button = (await sortHeader(() => {})).querySelector("button");
  expect(button?.className, "sort header has the same focus frame").toContain(
    HELP_FOCUS,
  );
  await act(async () => button?.focus());
  const popup = document.querySelector("[data-slot=tooltip-content]");
  expect(popup?.textContent, "focus on a sort header opens its help").toBe(
    "Cost per click in USD.",
  );
  expect(
    button?.getAttribute("aria-describedby"),
    "open help is linked to its trigger",
  ).toBe(popup?.id);
});

it("sorts once per press with help set, from one button", async () => {
  const toggle = vi.fn();
  const container = await sortHeader(toggle);
  await act(async () => container.querySelector("button")?.click());
  expect(toggle, "a press sorts once with help set").toHaveBeenCalledTimes(1);
  expect(
    container.querySelectorAll("button button"),
    "no button inside a button",
  ).toHaveLength(0);
});

it("keeps a sort header's help closed when it is pressed", async () => {
  const container = await sortHeader(() => {});
  const button = container.querySelector("button");
  await act(async () => button?.focus());
  await act(async () => button?.click());
  expect(
    document.querySelector("[data-slot=tooltip-content]"),
    "a press on a sort header leaves its help closed",
  ).toBeNull();
});
