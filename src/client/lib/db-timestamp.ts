/**
 * Parses a timestamp read from either database. Postgres stores ISO-8601 with
 * a trailing Z. SQLite's current_timestamp is UTC as "YYYY-MM-DD HH:MM:SS"
 * with no zone marker, which `new Date` would read as local time.
 */
export function parseDbTimestamp(value: string): Date {
  return new Date(
    /^\d{4}-\d{2}-\d{2} /.test(value) ? `${value.replace(" ", "T")}Z` : value,
  );
}

/**
 * A database timestamp as "YYYY-MM-DD HH:MM" in UTC, which spreadsheets sort
 * and parse as a date. Empty when the value can't be read.
 */
export function formatExportTimestamp(value: string): string {
  const date = parseDbTimestamp(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 16).replace("T", " ");
}

// A stored time in the viewer's locale. A string is read as a database timestamp, a number as epoch milliseconds.
// Unreadable: a string shows as given; a Date or number shows "Invalid Date", as toLocaleString always did.
function formatStored(
  timestamp: string | number | Date,
  options: Intl.DateTimeFormatOptions,
): string {
  const date =
    typeof timestamp === "string"
      ? parseDbTimestamp(timestamp)
      : new Date(timestamp);
  if (Number.isNaN(date.getTime()))
    return typeof timestamp === "string" ? timestamp : "Invalid Date";
  return date.toLocaleString(undefined, options);
}

/** A stored run's date, e.g. "Nov 21, 2026". */
export const formatRunDay = (timestamp: string | number | Date) =>
  formatStored(timestamp, { month: "short", day: "numeric", year: "numeric" });

/** A stored run's date and time, e.g. "Nov 23, 2026, 3:04 PM". */
export const formatRunTime = (timestamp: string | number) =>
  formatStored(timestamp, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
