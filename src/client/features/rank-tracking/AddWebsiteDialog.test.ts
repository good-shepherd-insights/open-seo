// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
} from "@/client/components/ui/alert-dialog";
import { Dialog, DialogContent } from "@/client/components/ui/dialog";
import { SerpLocationCombobox } from "@/client/components/SerpLocationCombobox";
import { KeywordPicker } from "./AddWebsiteFields";

// The place field's lookups need the Worker runtime and are never reached here.
vi.mock("@/serverFunctions/serp-locations", () => ({
  searchSerpLocations: vi.fn(() => new Promise(() => {})),
  prewarmSerpLocations: vi.fn(() => new Promise(() => {})),
}));

// A typed keyword with no break points.
const LONG = "emergencywaterheaterrepairannapolismarylandsameday";

it("keeps the rank tracking dialog as wide as the screen allows: one column, and a long keyword chip wraps", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        Dialog,
        { open: true },
        h(
          DialogContent,
          null,
          h(KeywordPicker, {
            chips: [LONG],
            picked: [LONG],
            suggested: false,
            error: null,
            onChipsChange: () => {},
            onPickedChange: () => {},
          }),
        ),
      ),
    ),
  );
  const dialog = document.querySelector("[data-slot=dialog-content]");
  expect(dialog?.className, "dialog column classes").toContain("grid-cols-1");
  const chip = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === LONG,
  );
  const classes = chip?.className.split(" ");
  // h-10 would get the theme's 44px; one line stays 36px with min-h-9 and py-1.5.
  expect(classes, "keyword chip classes").toEqual(
    expect.arrayContaining(["whitespace-normal", "min-h-9", "py-1.5"]),
  );
  expect(classes, "keyword chip classes").not.toContain("h-9");
  expect(classes, "keyword chip classes").not.toContain("h-10");
  await act(async () => root.unmount());
});

it("gives alert dialogs the same single column", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(h(AlertDialog, { open: true }, h(AlertDialogContent, null))),
  );
  const dialog = document.querySelector("[data-slot=alert-dialog-content]");
  expect(dialog?.className, "alert dialog column classes").toContain(
    "grid-cols-1",
  );
  await act(async () => root.unmount());
});

it("keeps the place list as wide as its field on phones and sized to its labels from sm", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client: new QueryClient() },
        h(SerpLocationCombobox, {
          value: undefined,
          onChange: () => {},
          countryCode: "us",
        }),
      ),
    ),
  );
  // The list opens on a press in the field (Base UI useClick, mousedown).
  await act(async () => {
    document
      .querySelector("input")
      ?.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: 0 }),
      );
  });
  const list = document.querySelector("[data-slot=combobox-content]");
  const classes = list?.className.split(" ");
  expect(classes, "place list classes").toContain("sm:w-max");
  expect(classes, "place list classes").not.toContain("w-max");
  await act(async () => root.unmount());
});
