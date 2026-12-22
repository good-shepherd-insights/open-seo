import type { ComponentProps, ReactElement } from "react";
import { flexRender, type Table as TanStackTable } from "@tanstack/react-table";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import { EmptyState } from "@/client/components/EmptyState";
import { Button, buttonVariants } from "@/client/components/ui/button";
import { Table } from "@/client/components/ui/table";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";

// Shared building blocks for the dashboard cards.
export const moreDetailsClass = cn(
  buttonVariants({ variant: "link", size: "sm" }),
  "px-0",
);

/** A card's link to its tool: an arrow icon, named by its aria-label and title. */
export const openToolClass = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-11 text-(--body) [&_svg:not([class*='size-'])]:size-[18px]",
);

/**
 * `openToolClass` in a card header: a 36px tap box (44px on touch) laid out
 * as its 18px icon, so the icon meets the content edge and the title row
 * keeps the title's own height whether or not a card has this link.
 */
export const cardOpenToolClass = cn(
  openToolClass,
  "-my-2.25 -mr-2.25 size-9 pointer-coarse:-my-3.25 pointer-coarse:-mr-3.25 pointer-coarse:size-11",
);

/** Supporting text beside a card title. */
/** "sc-domain:example.com" → "example.com"; "https://example.com/blog/" → "example.com/blog". */
export function gscPropertyLabel(siteUrl: string) {
  return siteUrl
    .replace(/^sc-domain:/, "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

export const cardMetaClass = "text-sm font-normal text-muted-foreground";

/** Card tables share the title's edges, and their rows aren't clickable. */
// Headers wrap at spaces and long domains or keywords break, so a card's
// table fits a phone; numbers keep their width. Phones get 8px cell gaps.
// The first column keeps 96px, so huge numbers scroll the table instead
// of crushing the name.
const cardTableClass =
  "[&_td:first-child]:pl-0 [&_td:first-child]:[overflow-wrap:anywhere] [&_td:first-child]:min-w-24 [&_td:last-child]:pr-0 [&_th]:whitespace-normal [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 [&_tr]:hover:bg-transparent max-sm:[&_td]:px-2 max-sm:[&_th]:px-2";

// Phones show the first column only, with the row's values stacked under it
// (as in the Local SEO keyword table); wider screens show the columns.
// Labels get one fixed width, so values line up from row to row, and sit on
// the first line of a value that wraps.
export const WIDE_ONLY = "hidden sm:table-cell";
// A STACKED value too long for the value column, such as a page address: it
// gets its own full-width line under its label and breaks anywhere.
export const STACKED_FULL = "col-span-2 [overflow-wrap:anywhere]";
// Selection column meta for a stacked table: on phones the 16px checkbox sits
// centred on the first 20px line of the row, not the middle of the stacked values.
export const STACKED_SELECT = {
  cellClassName: "max-sm:pt-2.5 max-sm:align-top",
};
export const STACKED =
  "mt-1 grid grid-cols-[6rem_1fr] items-baseline gap-x-3 gap-y-1 text-xs font-normal text-muted-foreground sm:hidden";

/** The sortable headers that WIDE_ONLY hides on phones. */
function stackedSortHeaders<T>(table: TanStackTable<T>) {
  return table
    .getFlatHeaders()
    .filter(
      (header) =>
        header.column.getCanSort() &&
        String(header.column.columnDef.meta?.headerClassName ?? "").includes(
          WIDE_ONLY,
        ),
    );
}

/**
 * Phones hide the wide columns, and their sort buttons with them, so the
 * same header buttons wrap in a row above the stacked rows. Pass it as a
 * DataTable's toolbar (or after it).
 */
export function StackedSortRow<T>({ table }: { table: TanStackTable<T> }) {
  const headers = stackedSortHeaders(table);
  if (headers.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Sort"
      className="flex flex-wrap items-center gap-x-5 px-4 text-xs font-medium text-muted-foreground sm:hidden [&_.w-full]:w-auto [&_button]:min-h-11"
    >
      {headers.map((header) => (
        <span key={header.id}>
          {flexRender(header.column.columnDef.header, header.getContext())}
        </span>
      ))}
    </div>
  );
}

/**
 * A table on a card. Its scroll box reaches the card's edges, so a table too
 * wide for a phone slides under the card's border instead of stopping in
 * the padding like cut-off text. Outside a card the spacing is unset and the
 * box stays the table's width.
 */
export function CardTable({
  className,
  ...props
}: ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn(cardTableClass, className)}
      containerClassName="-mx-(--card-spacing) w-[calc(100%+2*var(--card-spacing))] px-(--card-spacing)"
      {...props}
    />
  );
}

export function formatDay(timestamp: string): string {
  const ms = parseDbTimestamp(timestamp).getTime();
  if (Number.isNaN(ms)) return timestamp;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

/** A stored run's date, e.g. "Nov 21, 2026". Numbers are epoch milliseconds. */
export function formatRunDay(timestamp: string | number | Date): string {
  const date =
    typeof timestamp === "string"
      ? parseDbTimestamp(timestamp)
      : new Date(timestamp);
  // Invalid: a string shows as given; a Date or number shows what toLocaleDateString always showed.
  if (Number.isNaN(date.getTime()))
    return typeof timestamp === "string" ? timestamp : "Invalid Date";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** A stored run's date and time, e.g. "Nov 23, 2026, 3:04 PM". */
export function formatRunTime(timestamp: string): string {
  const date = parseDbTimestamp(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** The line under a card's title: when its tool last ran, and on what. */
export function LastRunLine({
  parts,
}: {
  parts: (string | null | undefined)[];
}) {
  return (
    <p className="-mt-2 mb-3 text-[13px] text-muted-foreground">
      {parts.filter(Boolean).join(" · ")}
    </p>
  );
}

/** A card whose tool has never run here: says so and links to the tool. */
export function ToolNotRun({
  icon,
  tool,
  description,
  link,
}: {
  icon: LucideIcon;
  tool: string;
  description: string;
  /** The tool's page, as a router `Link` element. */
  link: ReactElement;
}) {
  return (
    <EmptyState
      variant="plain"
      icon={icon}
      title={`${tool} hasn't been run yet`}
      description={description}
      action={
        <Button variant="outline" nativeButton={false} render={link}>
          Open {tool}
        </Button>
      }
    />
  );
}
