// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

it("keeps every tooltip inside the screen, even one whose caller lifts its max width", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        TooltipProvider,
        null,
        h(
          Tooltip,
          { defaultOpen: true },
          h(TooltipTrigger, null, "Trigger"),
          h(TooltipContent, { className: "max-w-none" }, "Content"),
        ),
      ),
    ),
  );
  const popup = document.querySelector("[data-slot=tooltip-content]");
  expect(popup?.parentElement?.className, "tooltip width classes").toContain(
    "max-w-[calc(100vw-10px)]",
  );
  expect(popup?.className, "tooltip width classes").toContain("wrap-anywhere");
  await act(async () => root.unmount());
});
