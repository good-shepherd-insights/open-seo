import { sort } from "remeda";

/** Whether more pages exist, given the raw provider row count for this page
 *  (`response.items.length`). */
export function computeHasMore(
  offset: number,
  fetchedCount: number,
  totalCount: number | null | undefined,
  pageSize: number,
): boolean {
  return totalCount != null
    ? offset + fetchedCount < totalCount
    : fetchedCount === pageSize;
}

/** Whether a value is within the optional bounds; null is outside any bound. */
export const inRange = (value: number | null, min?: number, max?: number) =>
  (min == null || (value != null && value >= min)) &&
  (max == null || (value != null && value <= max));

/**
 * One page of a saved list, filtered and sorted here, as the DataForSEO
 * filters would: a view of saved rows never reaches DataForSEO, so it is
 * never billed.
 */
export function viewSavedRows<T>(
  rows: T[],
  view: {
    keep: (row: T) => boolean;
    sortValue: (row: T) => number | null;
    sortOrder: "asc" | "desc";
    page: number;
    pageSize: number;
  },
) {
  const direction = view.sortOrder === "asc" ? 1 : -1;
  const shown = sort(rows.filter(view.keep), (a, b) => {
    const x = view.sortValue(a);
    const y = view.sortValue(b);
    // Rows without the value go last either way, as DataForSEO sorts them.
    if (x == null || y == null)
      return (x == null ? 1 : 0) - (y == null ? 1 : 0);
    return (x - y) * direction;
  });
  const offset = (view.page - 1) * view.pageSize;
  return {
    page: view.page,
    totalCount: shown.length,
    hasMore: offset + view.pageSize < shown.length,
    rows: shown.slice(offset, offset + view.pageSize),
  };
}
