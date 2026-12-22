import { describe, expect, it } from "vitest";
import { formatRunDay } from "./cardParts";

const DAY = { month: "short", day: "numeric", year: "numeric" } as const;

describe("formatRunDay", () => {
  it("reads a database timestamp as UTC", () => {
    expect(formatRunDay("2026-11-21 12:00:00")).toBe(
      new Date(Date.UTC(2026, 10, 21, 12)).toLocaleDateString(undefined, DAY),
    );
  });

  it("reads epoch milliseconds and Dates", () => {
    const at = Date.UTC(2026, 10, 21, 12);
    const expected = new Date(at).toLocaleDateString(undefined, DAY);
    expect(formatRunDay(at)).toBe(expected);
    expect(formatRunDay(new Date(at))).toBe(expected);
  });

  it("shows unreadable values instead of throwing", () => {
    expect(formatRunDay(new Date("nope"))).toBe("Invalid Date");
    expect(formatRunDay("not a date")).toBe("not a date");
  });
});
