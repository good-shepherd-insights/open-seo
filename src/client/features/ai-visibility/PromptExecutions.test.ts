// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { AiObservationRow } from "@/shared/ai-visibility";
import { PromptExecutions } from "./PromptExecutions";

// The badges' module also holds the page's queries; their server calls need the Worker runtime.
vi.mock("@/serverFunctions/ai-visibility", () => ({}));

const row = (id: string): AiObservationRow => ({
  id,
  runId: id,
  promptId: "p1",
  prompt: "plumber near me",
  topic: "Plumbing",
  branded: false,
  engine: "google_ai_overview",
  status: "completed",
  answerStatus: "answered",
  brands: [],
  citationCount: 0,
  collectedAt: "2026-12-21T08:00:00.000Z",
  error: null,
});

it("tags scheduled runs at every width, and keeps the date and engine name readable on a phone", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      h(PromptExecutions, {
        executions: [
          {
            observation: row("o1"),
            run: { id: "o1", createdAt: "2026-12-21", trigger: "scheduled" },
          },
          {
            observation: row("o2"),
            run: { id: "o2", createdAt: "2026-12-20", trigger: "manual" },
          },
        ],
        selectedId: undefined,
        onSelect: () => {},
      }),
    ),
  );
  const [scheduled, manual] = document.querySelectorAll("li");
  const [date, engine] = scheduled?.querySelector("button")?.children ?? [];
  const tag = [...(date?.querySelectorAll("span") ?? [])].find(
    (span) => span.textContent === "Scheduled",
  );
  // Phones list every value the wide grid shows, so no breakpoint hides the tag.
  expect(tag, "Scheduled tag").toBeDefined();
  expect(tag?.className, "tag shown at every width").not.toMatch(
    /(^|\s|:)hidden\b/,
  );
  // The date may wrap, but never at the space between the time and its AM/PM.
  expect(
    date?.firstChild?.textContent,
    "time and AM/PM stay joined",
  ).not.toMatch(/\d (?=\S+$)/);
  expect(
    [...(engine?.classList ?? [])],
    "engine label takes the column's classes",
  ).toContain("items-start");
  // The button sets nowrap; a long engine name must wrap inside its column, not run off the card.
  expect(
    [engine, ...(engine?.querySelectorAll("*") ?? [])].map((el) =>
      el?.getAttribute("class")?.includes("whitespace-nowrap"),
    ),
    "engine name isn't clipped",
  ).not.toContain(true);
  expect([...(engine?.classList ?? [])], "engine name isn't clipped").toContain(
    "whitespace-normal",
  );
  expect(engine?.textContent).toBe("Google AI Overviews");
  expect(manual?.textContent).not.toMatch(/Scheduled|Baseline/);
  await act(async () => root.unmount());
});
