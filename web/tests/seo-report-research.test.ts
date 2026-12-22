import { describe, expect, it, vi } from "vitest";
vi.mock("cloudflare:workers", () => ({ env: {} }));
import { siteOf } from "../src/lib/seo-report/research";

describe("siteOf", () => {
  it("never shows Google's redirect as the page's address", () => {
    expect(
      siteOf({
        type: "organic",
        domain: "google.com",
        url: "https://google.com/goto?url=CAES",
        breadcrumb: "https://www.ricelawmd.com › car-accidents",
      }),
    ).toEqual({ site: "ricelawmd.com", url: null });
  });

  it("keeps a plain result's site and address", () => {
    expect(
      siteOf({ type: "organic", domain: "www.a.com", url: "https://a.com/p" }),
    ).toEqual({ site: "a.com", url: "https://a.com/p" });
  });
});
