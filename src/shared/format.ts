/** Thousands separators for a count, in server copy and on screen: "500,000". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** A date as people read it, e.g. "November 16, 2026". */
export const formatLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
