import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SiteAuditReportDocument } from "./SiteAuditReportDocument";

vi.mock("cloudflare:workers", () => ({ env: {} }));

it("labels every table column on phones, since phones drop the table heads", () => {
  const issue = {
    issueType: "blocked-page",
    pageUrl: "https://example.com/a",
    severity: "critical",
    detailsJson: null,
  };
  const data = {
    audit: {
      startUrl: "https://example.com/",
      startedAt: "2026-01-01T00:00:00Z",
      excludePaths: [],
      pagesCrawled: 0,
      lighthouseCompleted: 0,
      lighthouseFailed: 0,
      maxPages: null,
    },
    overview: {
      issueTypes: [
        { issueType: issue.issueType, severity: "critical", pages: 1 },
      ],
      changes: null,
      health: null,
    },
    pages: [],
    issues: [issue],
    lighthouse: [],
    speed: null,
  };
  const html = renderToStaticMarkup(
    SiteAuditReportDocument({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the report reads
      data: data as unknown as Parameters<
        typeof SiteAuditReportDocument
      >[0]["data"],
      businessName: "[Business]",
    }),
  );
  const phone = html.split("@media screen and (max-width:639px)")[1] ?? "";
  const tables = [
    ...html.matchAll(
      /<table class="tb ev (\w+)"[^>]*>\s*<thead>(.*?)<\/thead>/gs,
    ),
  ];

  expect(tables.map(([, name]) => name)).toEqual(["fx", "ps", "pc", "il"]);
  for (const [, name, head] of tables) {
    const labels = [...head.matchAll(/<th[^>]*>(.*?)<\/th>/g)];
    for (const [index, [, label]] of labels.entries())
      expect(phone).toContain(
        `.wp-doc .${name} td:nth-child(${index + 1})::before{content:"${label}"}`,
      );
  }
});

it("writes report counts with commas", () => {
  const data = {
    audit: {
      startUrl: "https://example.com/",
      startedAt: "2026-01-20T12:00:00Z",
      excludePaths: [],
      pagesCrawled: 200,
      lighthouseCompleted: 0,
      lighthouseFailed: 0,
      maxPages: null,
    },
    previousStartedAt: "2025-12-13T12:00:00Z",
    overview: {
      issueTypes: [],
      changes: {
        fixed: [{ issueType: "rate-limited-page", pages: 23456 }],
        added: [{ issueType: "crawl-time-limit", pages: 34567 }],
        still: [{ issueType: "blocked-page", pages: 12345 }],
      },
      health: null,
    },
    pages: [],
    issues: [],
    lighthouse: [{ strategy: "mobile", failed: false, performanceScore: 50 }],
    speed: {
      testedPages: 200,
      causes: [{ key: "lcp", title: "Slow main image", pages: 200 }],
    },
  };
  const html = renderToStaticMarkup(
    SiteAuditReportDocument({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the report reads
      data: data as unknown as Parameters<
        typeof SiteAuditReportDocument
      >[0]["data"],
      businessName: "[Business]",
    }),
  );

  expect(html, "severity counts have commas").toContain("Dec 13 · 12,345");
  expect(html, "issues then tile has commas").toContain(
    'Issues then</span><span class="v">35,801<',
  );
  expect(html, "issues now tile has commas").toContain(
    'Issues now</span><span class="v">46,912<',
  );
  expect(html, "fixed and new tiles have commas").toMatch(
    /Fixed<\/span><span class="v"><span class="gd">23,456<\/span>.*New<\/span><span class="v"><span class="bad">34,567</s,
  );
  expect(html, "pages affected counts have commas").toContain(
    "12,345 → 12,345",
  );
});
