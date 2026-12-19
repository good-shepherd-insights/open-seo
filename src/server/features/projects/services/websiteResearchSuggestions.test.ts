import { describe, expect, it } from "vitest";
import { searchResultsForModel } from "./websiteResearchSuggestions";

describe("searchResultsForModel", () => {
  it("shows the model each organic result's site, never Google's redirect link", () => {
    expect(
      searchResultsForModel([
        {
          type: "organic",
          title: "Rice Law",
          url: null,
          redirectUrl: "https://google.com/goto?url=CAES",
          domain: "ricelawmd.com",
          description: "Injury lawyers",
        },
        { type: "local_pack", title: "Map", domain: "maps.google.com" },
      ]),
    ).toEqual([
      {
        title: "Rice Law",
        domain: "ricelawmd.com",
        description: "Injury lawyers",
      },
    ]);
  });
});
