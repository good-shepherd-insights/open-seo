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
