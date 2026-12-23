import { afterEach, describe, expect, it, vi } from "vitest";
import { bingSiteSummary } from "./bingClient";

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("./bingOAuth", () => ({ BingReconnectError: class extends Error {} }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("bingSiteSummary", () => {
  it("writes the 28-day window as words on the same calendar days", async () => {
    // Pinned west of UTC whatever TZ the run has, so a date-only string read in local time would print the day before.
    vi.stubEnv("TZ", "America/New_York");
    // The pin only counts if Date follows it.
    expect(new Date(2026, 11, 19).getTimezoneOffset()).toBe(300);
    // Bing's latest day is Dec 19, 2026 in Pacific time (noon UTC).
    const latest = Date.UTC(2026, 11, 19, 12);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          d: [{ Date: `/Date(${latest})/`, Clicks: 1, Impressions: 2 }],
        }),
      ),
    );

    const summary = await bingSiteSummary("token", "https://[site]/");

    expect(summary.window).toEqual({
      startDate: "2026-11-22",
      endDate: "2026-12-19",
    });
    expect(summary.period).toBe("Nov 22 to Dec 19, 2026");
  });
});
