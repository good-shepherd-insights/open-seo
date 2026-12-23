// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { SuggestedSearches } from "./SuggestedSearches";

it("keeps the suggestions to the card's width on phones, with the note under the search", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(SuggestedSearches, {
        items: [
          { key: "k", label: "a-long-unbroken-search-phrase", note: "Note" },
        ],
        renderLink: (_item, props) => h("a", props),
        afterRecentSearches: false,
      }),
    ),
  );
  expect(document.querySelector("ul")?.className, "list classes").toContain(
    "grid-cols-1",
  );
  // The note's span sits under the search's span, inside one wrapper.
  const note = [...document.querySelectorAll("span")].find(
    (el) => el.textContent === "Note",
  );
  expect(note?.parentElement?.className, "note row classes").toContain(
    "flex-col",
  );
  expect(note?.parentElement?.className, "note row classes").toContain(
    "sm:flex-row",
  );
  await act(async () => root.unmount());
});
