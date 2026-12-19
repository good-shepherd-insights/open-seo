import { describe, expect, it } from "vitest";
import { formatUsd, PLAN_TOP_UP_DISCOUNT_TIERS } from "./billing";

describe("formatUsd", () => {
  it("shows whole dollars bare and cents to two places", () => {
    expect([5, 1000, 4.7, 4.765, 0.123].map(formatUsd)).toEqual([
      "$5",
      "$1,000",
      "$4.70",
      "$4.77",
      "$0.12",
    ]);
  });

  it("writes the Plan's discount tiers out", () => {
    expect(PLAN_TOP_UP_DISCOUNT_TIERS).toBe(
      "Save 5%, 8% from $100, 10% from $500 and 12% from $1,000.",
    );
  });
});
