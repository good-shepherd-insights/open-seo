import { describe, expect, it } from "vitest";
import {
  formatExportTimestamp,
  formatRunDay,
  formatRunTime,
  parseDbTimestamp,
} from "./db-timestamp";

describe("database timestamps", () => {
  it("reads SQLite and Postgres forms of a time near UTC midnight as the same instant", () => {
    const instant = Date.UTC(2026, 6, 20, 0, 30);

    expect(parseDbTimestamp("2026-07-20 00:30:00").getTime()).toBe(instant);
    expect(parseDbTimestamp("2026-07-20T00:30:00.000Z").getTime()).toBe(
      instant,
    );
    expect(formatExportTimestamp("2026-07-20 00:30:00")).toBe(
      "2026-07-20 00:30",
    );
  });

  it("exports an unreadable timestamp as an empty cell", () => {
    expect(formatExportTimestamp("not a date")).toBe("");
  });
});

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

it("keeps a run time's AM/PM on the same line", () => {
  expect(
    formatRunTime("2026-11-23 15:04:00"),
    "a run time joins its AM/PM with a no-break space",
  ).toMatch(/\d\u00a0[AP]M$/);
});
