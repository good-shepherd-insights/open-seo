// Phones show a table's first column only, with the row's values stacked under
// it (as in the Local SEO keyword table); wider screens show the columns.
// The label column is as wide as the list's longest label, up to 8rem (a
// longer label wraps), so rows with the same labels line up; labels sit on the
// first line of a value that wraps.
const LIST =
  "mt-1 grid grid-cols-[fit-content(8rem)_1fr] items-baseline gap-x-3 gap-y-1 text-xs font-normal text-muted-foreground";
// For a list whose labels vary per row: one fixed label column keeps the values
// lined up down the table. Use as cn(STACK.x.list, FIXED_LABELS).
export const FIXED_LABELS = "grid-cols-[6rem_1fr]";
// Where a table stops stacking: `column` hides a column below that width,
// `list` shows the stacked list below it, `sortRow` shows the sort buttons
// of the hidden columns below it. sm (640px) unless the columns don't fit there.
// DataTable adds the rest: `select` puts a stacked row's checkbox on its first
// 20px text line, not the middle of the stacked values; `inset` gives the last
// column still showing the table's right inset (the hidden cells after it take
// `last:pr-4` away from it); `loadingSelect` keeps a loading row's checkbox
// cell as narrow as the loaded one.
export const STACK = {
  sm: {
    column: "hidden sm:table-cell",
    list: `${LIST} sm:hidden`,
    sortRow: "sm:hidden",
    select: "max-sm:pt-2.5 max-sm:align-top",
    inset: "max-sm:pr-4",
    loadingSelect: "max-sm:w-px",
  },
  md: {
    column: "hidden md:table-cell",
    list: `${LIST} md:hidden`,
    sortRow: "md:hidden",
    select: "max-md:pt-2.5 max-md:align-top",
    inset: "max-md:pr-4",
    loadingSelect: "max-md:w-px",
  },
  lg: {
    column: "hidden lg:table-cell",
    list: `${LIST} lg:hidden`,
    sortRow: "lg:hidden",
    select: "max-lg:pt-2.5 max-lg:align-top",
    inset: "max-lg:pr-4",
    loadingSelect: "max-lg:w-px",
  },
  xl: {
    column: "hidden xl:table-cell",
    list: `${LIST} xl:hidden`,
    sortRow: "xl:hidden",
    select: "max-xl:pt-2.5 max-xl:align-top",
    inset: "max-xl:pr-4",
    loadingSelect: "max-xl:w-px",
  },
} as const;
// A stacked value too long for the value column, such as a page address: it
// gets its own full-width line under its label and breaks anywhere.
export const STACKED_FULL = "col-span-2 [overflow-wrap:anywhere]";
