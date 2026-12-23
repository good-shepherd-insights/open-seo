// Phones show a table's first column only, with the row's values stacked under
// it (as in the Local SEO keyword table); wider screens show the columns.
// Labels get one fixed width, so values line up from row to row, and sit on
// the first line of a value that wraps.
const LIST =
  "mt-1 grid grid-cols-[6rem_1fr] items-baseline gap-x-3 gap-y-1 text-xs font-normal text-muted-foreground";
// Where a table stops stacking: `column` hides a column below that width,
// `list` shows the stacked list below it, `sortRow` shows the sort buttons
// of the hidden columns below it. sm (640px) unless the columns don't fit there.
export const STACK = {
  sm: {
    column: "hidden sm:table-cell",
    list: `${LIST} sm:hidden`,
    sortRow: "sm:hidden",
  },
  md: {
    column: "hidden md:table-cell",
    list: `${LIST} md:hidden`,
    sortRow: "md:hidden",
  },
} as const;
// A stacked value too long for the value column, such as a page address: it
// gets its own full-width line under its label and breaks anywhere.
export const STACKED_FULL = "col-span-2 [overflow-wrap:anywhere]";
// Selection column meta for a stacked table: on phones the 16px checkbox sits
// centred on the first 20px line of the row, not the middle of the stacked values.
export const STACKED_SELECT = {
  cellClassName: "max-sm:pt-2.5 max-sm:align-top",
};
