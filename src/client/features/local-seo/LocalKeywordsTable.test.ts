import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocalScanStatus } from "@/shared/local-seo";
import { LocalKeywordsTable } from "./LocalKeywordsTable";

process.env.TZ = "UTC";

type Data = Parameters<typeof LocalKeywordsTable>[0]["data"];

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
});
