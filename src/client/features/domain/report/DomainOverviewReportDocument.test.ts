import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DomainOverviewReportDocument } from "./DomainOverviewReportDocument";

it("labels every table column on phones from the same heads the tables show", () => {
  const html = renderToStaticMarkup(
    DomainOverviewReportDocument({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the report reads
      data: {
        domain: "example.com",
        area: null,
        savedAt: "2026-01-01T00:00:00Z",
        organicTraffic: 10,
        organicKeywords: 1,
        pagesTotal: 1,
        keywords: [
          {
            keyword: "k",
            position: 1,
            searchVolume: 1,
            traffic: 1,
            cpc: null,
            keywordDifficulty: 1,
            relativeUrl: "/",
            url: null,
          },
        ],
        pages: [
          { page: "/", relativePath: "/", organicTraffic: 10, keywords: 1 },
        ],
      } as unknown as Parameters<
        typeof DomainOverviewReportDocument
      >[0]["data"],
    }),
  );
  for (const [table, heads] of [
    ["kw", html.match(/<table class="tb kw">[\s\S]*?<\/thead>/)?.[0]],
    ["pg", html.match(/<table class="tb pg">[\s\S]*?<\/thead>/)?.[0]],
  ] as const) {
    const labels = [...(heads ?? "").matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map(
      (match) => match[1],
    );
    expect(labels.length, `${table} table has its heads`).toBeGreaterThan(3);
    labels.forEach((label, index) => {
      expect(
        html,
        `${table} column ${index + 1} is labelled "${label}" on phones`,
      ).toContain(
        `.wp-doc .${table} td:nth-child(${index + 1})::before{content:"${label}"}`,
      );
    });
  }
});
