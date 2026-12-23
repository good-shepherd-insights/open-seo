import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { RankTrackingDetailHeader } from "./RankTrackingDetailHeader";

// The SAM button needs the router; it plays no part in the date.
vi.mock("@/client/features/sam/SamInsight", () => ({
  useAnalyzeWithSam: () => ({ button: null, insight: null }),
}));

process.env.TZ = "UTC";

describe("RankTrackingDetailHeader", () => {
  it("shows the last check as a month-name date, not a numeric one", () => {
    const markup = renderToStaticMarkup(
      createElement(RankTrackingDetailHeader, {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the header reads
        config: {
          domain: "example.com",
          devices: "desktop",
          scheduleInterval: "daily",
          nextCheckAt: null,
        } as unknown as RankTrackingConfig,
        run: { lastCheckedAt: "2026-12-21 12:00:00" },
        costEstimate: undefined,
        hasBothDevices: false,
        activeDevice: "desktop",
        onActiveDeviceChange: () => {},
        comparePeriod: "7d",
        onComparePeriodChange: () => {},
        onEdit: () => {},
        onToggleAddKeywords: () => {},
        locationSwitcher: null,
      }),
    );

    expect(markup).toContain("Dec 21, 2026");
    expect(markup).not.toContain("12/21/2026");
  });
});
