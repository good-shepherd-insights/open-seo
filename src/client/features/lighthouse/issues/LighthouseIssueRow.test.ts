import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LighthouseIssueRow } from "./LighthouseIssueRow";
import type { LighthouseIssue } from "./types";

// The severity badge's module also loads audit server functions this render never calls.
vi.mock("@/serverFunctions/audit", () => ({ getAuditCapabilities: vi.fn() }));

const ISSUE: LighthouseIssue = {
  category: "performance",
  auditKey: "render-blocking-resources",
  title: "Eliminate render-blocking resources",
  description: "",
  score: 30,
  scoreDisplayMode: "numeric",
  displayValue: null,
  impactMs: 1200,
  impactBytes: 250_000,
  severity: "warning",
  items: [],
};

const phoneList = (issue: LighthouseIssue) => {
  const html = renderToStaticMarkup(
    h("table", null, h("tbody", null, h(LighthouseIssueRow, { issue }))),
  );
  return (html.match(/<dl[^>]*>.*?<\/dl>/)?.[0] ?? "").replace(/<[^>]+>/g, " ");
};

it("keeps an issue's category, impact and score under it below md, where their columns hide", () => {
  expect(
    phoneList(ISSUE),
    "phone list shows category, impact and score",
  ).toMatch(/Category\s+Performance\s+Impact\s+1\.2s \/ 244 KB\s+Score\s+30/);
  // No impact, no Impact entry.
  expect(
    phoneList({ ...ISSUE, impactMs: null, impactBytes: null }),
    "no Impact entry without an impact",
  ).toMatch(/^\s*Category\s+Performance\s+Score\s+30\s*$/);
  // Zero impact renders nothing, so no Impact entry either.
  expect(
    phoneList({ ...ISSUE, impactMs: 0, impactBytes: 0 }),
    "no Impact entry for a zero impact",
  ).toMatch(/^\s*Category\s+Performance\s+Score\s+30\s*$/);
});
