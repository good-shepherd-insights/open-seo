import { describe, expect, it } from "vitest";
import {
  formatUsd,
  formatUsdCents,
  PLAN_TOP_UP_DISCOUNT_TIERS,
} from "./billing";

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

  it("shows balances and usage to the cent with thousands separators", () => {
    // Rounds like toFixed(2), which these screens used before: 1.005 and 2.675 are
    // stored just under the half cent, so they stay $1.00 and $2.67.
    expect(
      [0, 0.004, 0.05, 12.5, 1234.5, 1234567.89, 0.005, 1.005, 2.675].map(
        formatUsdCents,
      ),
    ).toEqual([
      "$0.00",
      "$0.00",
      "$0.05",
      "$12.50",
      "$1,234.50",
      "$1,234,567.89",
      "$0.01",
      "$1.00",
      "$2.67",
    ]);
  });

  it("writes the Plan's discount tiers out", () => {
    expect(PLAN_TOP_UP_DISCOUNT_TIERS).toBe(
      "Save 5%, 8% from $100, 10% from $500 and 12% from $1,000.",
    );
  });
});
