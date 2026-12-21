import { describe, expect, it } from "vitest";
import { findingText, samFindings } from "@/client/features/sam/samFindings";

const text = (result: ReturnType<typeof samFindings.topKeywords>) =>
  result ? findingText(result) : null;

const keyword = (
  position: number | null,
  searchVolume = 100,
  url?: string,
) => ({
  keyword: `k${position}`,
  position,
  searchVolume,
  url,
});

describe("samFindings", () => {
  it("top keywords: counts those on page 2 or 3 and sums their volume", () => {
    const result = samFindings.topKeywords([
      keyword(4),
      keyword(11, 200),
      keyword(30, 300),
      keyword(31, 900),
    ]);
    expect(text(result)).toBe(
      "2 of the top 4 keywords sit on page 2 or 3 of Google. Together they get 500 searches a month.",
    );
  });

  it("top keywords: names one page that three of them lead to", () => {
    const url = "https://example.com/seafood";
    const result = samFindings.topKeywords([
      keyword(1, 100, url),
      keyword(2, 100, url),
      keyword(3, 100, url),
      keyword(4, 100, "https://example.com/"),
    ]);
    expect(text(result)).toBe(
      "3 of the top 4 keywords lead to one page, /seafood. A stronger page lifts all 3.",
    );
  });

  it("top keywords: quiet with their position range, null without positions", () => {
    expect(
      text(samFindings.topKeywords([keyword(1), keyword(4), keyword(12)])),
    ).toBe(
      "Nothing needs you here. The top 3 keywords hold positions 1 to 12.",
    );
    expect(samFindings.topKeywords([keyword(null)])).toBeNull();
  });

  it("site health: the critical issue on the most pages, else quiet", () => {
    const result = samFindings.siteHealth([
      { title: "Missing title", severity: "critical", count: 4 },
      { title: "Broken link", severity: "critical", count: 9 },
      { title: "Slow page", severity: "warning", count: 50 },
    ]);
    expect(findingText(result)).toBe(
      "Broken link is on 9 pages, the most of your 2 critical issues.",
    );
    // The dashboard's cut list states no count it can't see.
    const cut = samFindings.siteHealth(
      [{ title: "Broken link", severity: "critical", count: 9 }],
      false,
    );
    expect(findingText(cut)).toBe("Broken link is on 9 pages.");
    expect(
      samFindings.siteHealth([
        { title: "Slow page", severity: "warning", count: 50 },
      ]).kind,
    ).toBe("quiet");
  });

  it("search console: three striking-distance queries make a finding", () => {
    const rows = [{ impressions: 10 }, { impressions: 20 }];
    expect(samFindings.searchConsole([])).toBeNull();
    expect(samFindings.searchConsole(rows)?.kind).toBe("quiet");
    const result = samFindings.searchConsole([...rows, { impressions: 30 }]);
    expect(result && findingText(result)).toBe(
      "3 queries sit at positions 5 to 20, with 60 impressions between them.",
    );
    // A full list from the server is capped, so the count is a floor.
    const capped = samFindings.searchConsole(
      Array.from({ length: 100 }, () => ({ impressions: 1 })),
    );
    expect(capped && findingText(capped)).toBe(
      "At least 100 queries sit at positions 5 to 20. The top ones get 100 impressions between them.",
    );
  });

  it("backlinks: flags domains at the app's spam threshold", () => {
    const result = samFindings.backlinks([
      { spamScore: 40 },
      { spamScore: 39 },
      { spamScore: null },
    ]);
    expect(result && findingText(result)).toBe(
      "1 of the top 3 referring domains has a spam score of 40 or more.",
    );
    expect(samFindings.backlinks([{ spamScore: 5 }])?.kind).toBe("quiet");
  });

  it("rank tracking: page 2 keywords, and no quiet line without a top 10", () => {
    const result = samFindings.rankTracking([
      { position: 3, searchVolume: 900 },
      { position: 11, searchVolume: 100 },
      { position: 20, searchVolume: 50 },
    ]);
    expect(result && findingText(result)).toBe(
      "2 of your 3 tracked keywords sit on page 2. Together they get 150 searches a month.",
    );
    expect(
      samFindings.rankTracking([{ position: 40, searchVolume: 10 }]),
    ).toBeNull();
  });

  it("saved keywords: easy ones with volume, and says when the list is partial", () => {
    const rows = [
      { keywordDifficulty: 35, searchVolume: 100 },
      { keywordDifficulty: 10, searchVolume: 50 },
      { keywordDifficulty: 10, searchVolume: 0 },
      { keywordDifficulty: 36, searchVolume: 900 },
    ];
    const result = samFindings.savedKeywords(rows, 80);
    expect(result && findingText(result)).toBe(
      "2 of your 4 most recently updated saved keywords are easy to rank for (difficulty 35 or under). Together they get 150 searches a month.",
    );
  });
});
