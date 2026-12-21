import { describe, expect, it, vi } from "vitest";

const putTextToR2Mock = vi.hoisted(() => vi.fn());

vi.mock("@/server/lib/r2", () => ({
  putTextToR2: putTextToR2Mock,
}));

import { selectLighthouseSample, storeLighthouseResult } from "./lighthouse";

const okPage = (url: string) => ({
  url,
  statusCode: 200,
  fetchClass: "ok" as const,
});

describe("selectLighthouseSample", () => {
  it("does not spend checks on a bot challenge that answered 200", () => {
    const selected = selectLighthouseSample(
      [
        { ...okPage("https://example.com/"), fetchClass: "blocked" },
        okPage("https://example.com/about"),
      ],
      "https://example.com/",
      "auto",
    );

    expect(selected).toEqual(["https://example.com/about"]);
  });

  it("includes a start page reached through a trailing-slash redirect", () => {
    const pages = [
      ...Array.from({ length: 10 }, (_, index) =>
        okPage(`https://example.com/section${index}`),
      ),
      okPage("https://example.com/services/"),
    ];

    const selected = selectLighthouseSample(
      pages,
      "https://example.com/services",
      "auto",
    );

    expect(selected).toHaveLength(10);
    expect(selected[0]).toBe("https://example.com/services/");
  });

  it("prefers an exact start page when both slash forms return 2xx", () => {
    const selected = selectLighthouseSample(
      [
        okPage("https://example.com/services/"),
        okPage("https://example.com/services"),
      ],
      "https://example.com/services",
      "auto",
    );

    expect(selected[0]).toBe("https://example.com/services");
  });

  it("does not sample another page from the start page's template", () => {
    const selected = selectLighthouseSample(
      [
        okPage("https://example.com/products/123"),
        okPage("https://example.com/products/456"),
        okPage("https://example.com/about"),
      ],
      "https://example.com/products/123",
      "auto",
    );

    expect(selected).toEqual([
      "https://example.com/products/123",
      "https://example.com/about",
    ]);
  });
});

describe("storeLighthouseResult", () => {
  it("keeps scores and metrics when writing the payload to R2 fails", async () => {
    const result = {
      url: "https://example.com/",
      pageId: "page-1",
      strategy: "mobile" as const,
      performanceScore: 90,
      accessibilityScore: 95,
      bestPracticesScore: 92,
      seoScore: 98,
      lcpMs: 1200,
      cls: 0.02,
      inpMs: 80,
      ttfbMs: 150,
    };
    putTextToR2Mock.mockRejectedValueOnce(
      new Error("put: service unavailable (10043)"),
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const stored = await storeLighthouseResult({
        projectId: "project-1",
        auditId: "audit-1",
        fetched: { result, payloadJson: '{"scores":{}}' },
      });

      expect(stored).toEqual(result);
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("10043"));
    } finally {
      errorSpy.mockRestore();
    }
  });
});
