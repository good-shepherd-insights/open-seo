import { describe, expect, it } from "vitest";
import { samCardFindings } from "@/client/features/sam/samCardFindings";
import { findingText } from "@/client/features/sam/samFindings";

const text = (result: ReturnType<typeof samCardFindings.keywordResearch>) =>
  result ? findingText(result) : null;

const kw = (keywordDifficulty: number | null, searchVolume = 100) => ({
  keywordDifficulty,
  searchVolume,
});
const site = (organicTraffic: number | null, isProject = false) => ({
  isProject,
  organicTraffic,
});
const row = (positions: Record<string, number | null>) => ({ positions });

describe("samCardFindings", () => {
  it("keyword research: counts the easy ones and sums their volume", () => {
    const { keywordResearch } = samCardFindings;
    expect(
      text(keywordResearch([kw(10, 2400), kw(35, 1300), kw(36), kw(80)])),
    ).toBe(
      "2 of the top 4 keywords are easy to rank for (difficulty 35 or under). Together they get 3,700 searches a month.",
    );
    expect(text(keywordResearch([kw(36), kw(80)]))).toBe(
      "None of the top 2 keywords is easy to rank for.",
    );
    expect(text(keywordResearch([kw(10)]))).toBe(
      "The top keyword is easy to rank for.",
    );
    expect(keywordResearch([kw(null)])).toBeNull();
  });

  it("competitors: counts rivals with more traffic, only where both have a figure", () => {
    const { competitors } = samCardFindings;
    expect(
      text(
        competitors([
          site(1508, true),
          site(3100),
          site(2050),
          site(900),
          site(null),
        ]),
      ),
    ).toBe(
      "2 of your 3 competitors get more estimated organic traffic than you.",
    );
    expect(text(competitors([site(1508, true), site(900), site(800)]))).toBe(
      "Nothing needs you here. None of your 2 competitors gets more estimated organic traffic than you.",
    );
    expect(text(competitors([site(1508, true), site(3100)]))).toBe(
      "Your competitor gets more estimated organic traffic than you.",
    );
    expect(competitors([site(null, true), site(3100)])).toBeNull();
    expect(competitors([site(1508, true), site(null)])).toBeNull();
  });

  it("rankings: above you only where the saved positions prove it", () => {
    const { rankingsAbove } = samCardFindings;
    const rows = [
      row({ me: 8, a: 3 }), // above: both ranked, theirs higher
      row({ me: null, a: 40 }), // you unranked in your top 100: proves it
      row({ me: null, a: 150 }), // outside your depth: unknown, not above
      row({ me: 2, a: null }), // they're unranked: not above
      row({ me: 5 }), // no competitor tracks it: not compared
    ];
    expect(text(rankingsAbove(rows, "me", 100))).toBe(
      "A competitor ranks above you on 2 of the 4 tracked keywords competitors also track.",
    );
    expect(
      text(
        rankingsAbove(
          [row({ me: 1, a: 4 }), row({ me: 2, b: null })],
          "me",
          100,
        ),
      ),
    ).toBe(
      "Nothing needs you here. No competitor ranks above you on the 2 tracked keywords competitors also track.",
    );
    expect(text(rankingsAbove([row({ me: 9, a: 1 })], "me", 100))).toBe(
      "A competitor ranks above you on the tracked keyword a competitor also tracks.",
    );
    expect(rankingsAbove([row({ me: 3 })], "me", 100)).toBeNull();
  });

  it("GA4: sessions against the period before", () => {
    const { ga4Sessions } = samCardFindings;
    expect(text(ga4Sessions(1234, 1402))).toBe(
      "Organic sessions are down 12%: 1,234 sessions, against 1,402 in the period before.",
    );
    expect(text(ga4Sessions(1500, 1402))).toBe(
      "Nothing needs you here. Organic sessions are up 7% on the period before.",
    );
    expect(text(ga4Sessions(1402, 1402))).toBe(
      "Nothing needs you here. Organic sessions are level with the period before.",
    );
    expect(text(ga4Sessions(1, 2))).toBe(
      "Organic sessions are down 50%: 1 session, against 2 in the period before.",
    );
    expect(ga4Sessions(10, 0)).toBeNull();
    expect(ga4Sessions(null, 10)).toBeNull();
  });
});
