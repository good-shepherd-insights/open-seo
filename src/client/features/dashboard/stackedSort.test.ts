import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT = join(__dirname, "..", "..");

// Each file whose sortable columns hide on phones, and the file that renders
// their StackedSortRow.
const SORT_ROW_FOR: Record<string, string> = {
  "features/search-performance/SearchPerformanceColumns.tsx":
    "features/search-performance/SearchPerformanceParts.tsx",
  "features/saved-keywords/SavedKeywordsTable.tsx":
    "features/saved-keywords/SavedKeywordsTable.tsx",
  "features/local-seo/LocalKeywordsTable.tsx":
    "features/local-seo/LocalKeywordsTable.tsx",
  "features/rank-tracking/RankTrackingColumns.tsx":
    "features/rank-tracking/RankTrackingTable.tsx",
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
      ? [path]
      : [];
  });
}

describe("stacked tables keep sorting on phones", () => {
  it("gives every table that hides sortable columns a sort row", () => {
    const stackedSortable = sourceFiles(CLIENT)
      .filter((path) => {
        const text = readFileSync(path, "utf8");
        return text.includes("SortableHeader") && text.includes("WIDE_ONLY");
      })
      .map((path) => path.slice(CLIENT.length + 1));
    expect(stackedSortable.length).toBeGreaterThan(0);
    for (const file of stackedSortable) {
      const renderer = SORT_ROW_FOR[file];
      expect(renderer, `${file} hides sortable columns on phones`).toBeTruthy();
      expect(readFileSync(join(CLIENT, renderer), "utf8")).toContain(
        "<StackedSortRow",
      );
    }
  });
});
