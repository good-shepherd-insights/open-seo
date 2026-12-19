import { describe, expect, it } from "vitest";
import { serpRowLink } from "./serpRowLink";

describe("serpRowLink", () => {
  it("links the page when its URL is known", () => {
    expect(serpRowLink({ url: "https://a.com/p", domain: "a.com" })).toEqual({
      href: "https://a.com/p",
      isSite: false,
    });
  });

  it("links the site when the page was hidden behind a redirect", () => {
    expect(serpRowLink({ url: "", domain: "ricelawmd.com" })).toEqual({
      href: "https://ricelawmd.com/",
      isSite: true,
    });
  });

  it("links nothing without a page or a site", () => {
    expect(serpRowLink({ url: "", domain: "" })).toBeNull();
    expect(serpRowLink({ url: "javascript:alert(1)", domain: "" })).toBeNull();
  });
});
