import { describe, expect, it } from "vitest";
import { formatMonthLabel, span } from "./format";

it("gives a range inside one year the year once", () => {
  expect(
    span({ from: "2026-11-22", to: "2026-12-19" }),
    "range in one year",
  ).toBe("Nov 22 to Dec 19, 2026");
});

it("gives each end of a range across a year end its own year", () => {
  expect(
    span({ from: "2026-12-20", to: "2027-01-16" }),
    "range across a year end",
  ).toBe("Dec 20, 2026 to Jan 16, 2027");
});

describe("formatMonthLabel", () => {
  it("labels the month it was given", () => {
    expect(formatMonthLabel("2026-03-01")).toBe(
      new Date(2026, 2, 1).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      }),
    );
  });

  it("writes the year in full", () => {
    expect(formatMonthLabel("2026-08-01"), "four-digit year").toMatch(
      /\b2026\b/,
    );
  });
});
