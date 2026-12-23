import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { STACK } from "@/client/components/table/stacked";
import { LocalScanStatus } from "@/shared/local-seo";
import { LocalKeywordsTable } from "./LocalKeywordsTable";

process.env.TZ = "UTC";

type Data = Parameters<typeof LocalKeywordsTable>[0]["data"];

/** History view of one keyword with two done checks, Jan 15 then Feb 15. */
const renderHistory = () => {
  const check = (id: string, createdAt: string) => ({
    id,
    createdAt,
    status: LocalScanStatus.Completed,
  });
  return renderToStaticMarkup(
    createElement(LocalKeywordsTable, {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the history table reads
      data: {
        keywords: [{ id: "k1", keyword: "plumber annapolis md" }],
        scans: [],
        checks: [
          check("c1", "2026-01-15T12:00:00.000Z"),
          check("c2", "2026-02-15T12:00:00.000Z"),
        ],
      } as unknown as Data,
      history: true,
      onSelect: () => {},
      onManage: () => {},
    }),
  );
};

describe("LocalKeywordsTable", () => {
  it("shows when a keyword was last checked without seconds", () => {
    const markup = renderToStaticMarkup(
      createElement(LocalKeywordsTable, {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the table reads
        data: {
          keywords: [{ id: "k1", keyword: "plumber annapolis md" }],
          scans: [
            {
              id: "s1",
              keywordId: "k1",
              createdAt: "2026-12-21 15:04:05",
              status: LocalScanStatus.Completed,
              summary: {
                completed: 5,
                found: 3,
                averageRank: 2.1,
                top3Percent: 40,
              },
            },
          ],
          checks: [],
        } as unknown as Data,
        history: false,
        onSelect: () => {},
        onManage: () => {},
      }),
    );

    expect(markup).not.toMatch(/\d:\d{2}:\d{2}/);
    expect(markup).toContain("Dec 21, 2026");
  });

  it("stacks each check under the keyword on phones, newest first", () => {
    const markup = renderHistory();

    const labels = [...markup.matchAll(/<dt>(.*?)<\/dt>/g)].map((m) =>
      m[1].slice(0, 6),
    );
    expect(labels, "stacked check labels").toEqual(["Feb 15", "Jan 15"]);
    expect(markup, "labels on one line").toContain(
      "grid-cols-[auto_1fr] whitespace-nowrap",
    );
    const checkHeaders = [
      ...markup.matchAll(/<th[^>]*class="([^"]*)"[^>]*>(.*?)<\/th>/g),
    ].filter((m) => /Jan 15|Feb 15/.test(m[2]));
    expect(
      checkHeaders.map((m) => m[1].includes(STACK.sm.column)),
      "check columns show from sm, where the stacked list hides",
    ).toEqual([true, true]);
  });

  it("puts the newest check beside the keyword", () => {
    const markup = renderHistory();

    const headers = [...markup.matchAll(/<th[^>]*>(.*?)<\/th>/g)];
    expect(
      headers.map((m) => m[1].replace(/<[^>]*>/g, "").slice(0, 7)),
      "local check columns newest first",
    ).toEqual(["Keyword", "Feb 15,", "Jan 15,"]);
  });

  it("stacks a keyword's latest values under it below md", () => {
    const markup = renderToStaticMarkup(
      createElement(LocalKeywordsTable, {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the table reads
        data: {
          keywords: [{ id: "k1", keyword: "plumber annapolis md" }],
          scans: [],
          checks: [],
        } as unknown as Data,
        history: false,
        onSelect: () => {},
        onManage: () => {},
      }),
    );

    for (const name of [
      "Avg. rank",
      "Top-3 coverage",
      "Points found",
      "Last checked",
    ]) {
      const th = [
        ...markup.matchAll(/<th[^>]*class="([^"]*)"[^>]*>(.*?)<\/th>/g),
      ].find((m) => m[2].includes(name));
      expect(th?.[1], `${name} column hides below md`).toContain(
        STACK.md.column,
      );
    }
    expect(markup, "stacked list shows below md").toMatch(
      /<dl class="[^"]*md:hidden[^"]*">/,
    );
  });
});
