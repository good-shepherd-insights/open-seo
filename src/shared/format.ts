/** Thousands separators for a count, in server copy and on screen: "500,000". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A short date without the year, in UTC: "Nov 22". */
export const day = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "";

/** A short date with the year, in UTC: "Nov 22, 2026". */
export const fullDay = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

/** A date range: "Nov 22 to Dec 19, 2026"; the start keeps its year when the
 * range crosses a year end: "Dec 20, 2026 to Jan 16, 2027". */
export const span = (range: { from: string; to: string }) =>
  `${new Date(range.from).getUTCFullYear() === new Date(range.to).getUTCFullYear() ? day(range.from) : fullDay(range.from)} to ${fullDay(range.to)}`;

/** A date as people read it, e.g. "November 16, 2026". */
export const formatLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
