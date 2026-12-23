/** Thousands separators for a count, in server copy and on screen: "500,000". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A date or time that may wrap, but never between the time and its AM/PM:
 * the space after the last digit, before the final word, becomes a no-break
 * space ("Dec 28, 10:00\u00a0AM"). Text without one is returned as it is. */
export const keepTimeWithAmPm = (text: string) =>
  text.replace(/(\d)\s(?=\S+$)/, "$1\u00a0");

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

const DATE_ONLY = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

/**
 * A calendar date, read in the reader's own timezone.
 *
 * `new Date("2026-03-01")` is UTC midnight, and rendering that with
 * `toLocaleDateString` shows the day before anywhere west of UTC: the whole of
 * the Americas sees "Feb 28". These values are calendar dates rather than
 * instants — `normalizeHistoryDate` slices every history date to `YYYY-MM-DD`
 * before it reaches the client — so they are built as local dates. A value that
 * does carry a time is left to `Date` to parse, where the offset is real.
 */
export function parseDisplayDate(value: string) {
  const dateOnly = DATE_ONLY.exec(value);
  if (!dateOnly) return new Date(value);
  const [, year, month, dayOfMonth] = dateOnly;
  return new Date(Number(year), Number(month) - 1, Number(dayOfMonth ?? "1"));
}

export function formatMonthLabel(value: string) {
  const parsed = parseDisplayDate(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}
