import { describe, expect, it } from "vitest";
import { APP_REPORT_SKILLS } from "@/shared/report-types";
import { reportTypeName, SKILLS } from "./reportTypes";

describe("reportTypeName", () => {
  it("names every agent skill and every type the app writes, never showing a slug", () => {
    const slugs = [
      ...SKILLS.map((skill) => skill.slug),
      ...Object.values(APP_REPORT_SKILLS),
    ];
    for (const slug of slugs) {
      const name = reportTypeName(slug);
      expect(name).not.toBe("—");
      expect(name).not.toBe(slug);
    }
  });

  it("shows an em dash for an unknown slug or no type", () => {
    expect(reportTypeName("not-a-report-type")).toBe("—");
    expect(reportTypeName(null)).toBe("—");
  });
});
