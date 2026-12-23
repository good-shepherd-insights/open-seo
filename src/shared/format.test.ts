import { expect, it } from "vitest";
import { span } from "./format";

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
