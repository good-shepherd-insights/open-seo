import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { expect, it, vi } from "vitest";
import { BacklinksTable } from "./BacklinksTable";
import { ReferringDomainsTable } from "./ReferringDomainsTable";
import { TopPagesTable } from "./TopPagesTable";
import type { BacklinksRow, ReferringDomainRow } from "./backlinksPageTypes";
import type { BacklinksDomainExpansion } from "./useBacklinksDomainExpansion";

// Below the stack width each table lists the hidden columns under the first
// cell: every label with its row's value, as the columns show them.
const n = (value: number) => value.toLocaleString();
const sort = { sorting: [], onSortingChange: vi.fn() };

const domainRow: ReferringDomainRow = {
  domain: "example.org",
  backlinks: 1234567,
  referringPages: 12,
  rank: 300,
  spamScore: 4.5,
  firstSeen: null,
  brokenBacklinks: 2,
  brokenPages: 1,
};
const domainPairs = (dr?: string) => [
  ["Backlinks", n(1234567)],
  ["Referring Pages", "12"],
  ["Rank", "300"],
  ...(dr ? [["Ahrefs DR", dr]] : []),
  ["Spam", "4.5"],
  ["First Seen", "-"],
  ["Issues", "Broken links: 2Broken pages: 1"],
];
const domains = (
  row: ReferringDomainRow,
  domainRatings: Record<string, number> | null,
) =>
  createElement(ReferringDomainsTable, {
    rows: [row],
    domainRatings,
    target: "example.com",
    ...sort,
  });

const linkRow: BacklinksRow = {
  domainFrom: "example.net",
  urlFrom: "https://example.net/blog/post",
  urlTo: "https://example.com/services",
  anchor: "water heaters",
  itemType: null,
  isDofollow: true,
  relAttributes: [],
  rank: 12,
  domainFromRank: 34,
  pageFromRank: null,
  spamScore: null,
  firstSeen: null,
  lastSeen: null,
  isLost: false,
  isBroken: false,
  linksCount: 3,
};
const linkPairs = (dr?: string) => [
  ["Target", "/services"],
  ["Anchor", "water heaters"],
  ["Flags", "3 links"],
  ["Link", "12"],
  ["DA", "34"],
  ...(dr ? [["Ahrefs DR", dr]] : []),
  ["Spam", "-"],
  ["First Seen", "-"],
];
const links = (
  domainRatings: Record<string, number> | null,
  expanded = false,
  row = linkRow,
  entriesByDomain: BacklinksDomainExpansion["entriesByDomain"] = {},
) =>
  createElement(BacklinksTable, {
    rows: [row],
    domainRatings,
    target: "example.com",
    expansion: expanded
      ? {
          expandedDomains: new Set(["example.net"]),
          entriesByDomain,
          toggleDomain: vi.fn(),
        }
      : null,
    ...sort,
  });
const topPages = createElement(TopPagesTable, {
  rows: [
    {
      page: "https://example.com/services/water-heaters",
      backlinks: 1234567,
      referringDomains: 3,
      rank: 40,
      brokenBacklinks: null,
    },
  ],
  ...sort,
});

// [case, table, the cell holding the list, its label/value pairs or null for no list]
const cases: [string, ReactElement, string, string[][] | null][] = [
  [
    "Top pages: every number under the address",
    topPages,
    "tr:nth-child(1) td:nth-child(1)",
    [
      ["Backlinks", n(1234567)],
      ["Referring Domains", "3"],
      ["Rank", "40"],
      ["Broken Backlinks", "-"],
    ],
  ],
  [
    "Referring domains: every column under the domain, no DR before ratings",
    domains(domainRow, null),
    "tr:nth-child(1) td:nth-child(2)",
    domainPairs(),
  ],
  [
    "Referring domains: DR listed once ratings are given",
    domains(domainRow, { "example.org": 55 }),
    "tr:nth-child(1) td:nth-child(2)",
    domainPairs("55.0"),
  ],
  [
    "Referring domains: a row without a domain still lists its values",
    domains({ ...domainRow, domain: null }, null),
    "tr:nth-child(1) td:nth-child(2)",
    domainPairs(),
  ],
  [
    "Backlinks: every column under the source, no DR before ratings",
    links(null),
    "tr:nth-child(1) td:nth-child(2)",
    linkPairs(),
  ],
  [
    "Backlinks: DR listed once ratings are given",
    links({ "example.net": 61 }),
    "tr:nth-child(1) td:nth-child(2)",
    linkPairs("61.0"),
  ],
  [
    "Backlinks: a loading status row lists nothing",
    links(null, true),
    "tr:nth-child(2) td:nth-child(2)",
    null,
  ],
];

it.each(cases)("%s", (_name, table, cell, want) => {
  const $ = load(renderToStaticMarkup(table));
  const td = $(`tbody ${cell}`);
  expect(td).toHaveLength(1);
  const items = td.find("dl").children("dt, dd");
  const pairs = items
    .filter("dt")
    .map((_index, dt) => [[$(dt).text(), $(dt).next("dd").text()]])
    .get();
  if (want) expect(pairs).toEqual(want);
  else {
    expect(td.text()).toContain("Loading links");
    expect(items).toHaveLength(0);
  }
});

// Backlinks has the most columns, so it stacks below xl; the others below lg.
it.each([
  ["Backlinks stack below xl", links(null), "xl"],
  ["Referring domains stack below lg", domains(domainRow, null), "lg"],
  ["Top pages stack below lg", topPages, "lg"],
] as const)("%s", (_name, table, at) => {
  const $ = load(renderToStaticMarkup(table));
  expect(
    $("thead th").last().attr("class"),
    "columns hide below the stack width",
  ).toContain(`${at}:table-cell`);
  expect(
    $("tbody dl").first().attr("class"),
    "list shows below the stack width",
  ).toContain(`${at}:hidden`);
});

it("Backlinks: an opened domain with no other links", () => {
  const $ = load(
    renderToStaticMarkup(
      links(null, true, linkRow, {
        "example.net": { status: "ready", rows: [linkRow] },
      }),
    ),
  );
  expect($("tbody tr:nth-child(2)").text(), "the status row").toBe(
    "No other links from this domain.",
  );
  expect(
    $("tbody tr:nth-child(1) [role=checkbox]"),
    "the link row keeps its checkbox",
  ).toHaveLength(1);
  expect(
    $("tbody tr:nth-child(2) [role=checkbox]"),
    "the status row draws no checkbox",
  ).toHaveLength(0);
});

it("Backlinks: a link without flags lists the dash", () => {
  const $ = load(
    renderToStaticMarkup(links(null, false, { ...linkRow, linksCount: null })),
  );
  const flags = $("tbody dl dt")
    .filter((_index, dt) => $(dt).text() === "Flags")
    .next("dd")
    .children("div");
  expect(flags, "the Flags value holds its div").toHaveLength(1);
  // :empty fails on any child node, whitespace text included.
  expect(flags.contents(), "no flags leaves the div empty").toHaveLength(0);
});
