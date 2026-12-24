import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { HelpLabel } from "@/client/components/HelpLabel";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Spinner } from "@/client/components/ui/spinner";
import { STACK, STACKED_FULL } from "@/client/components/table/stacked";
import type { BacklinksRow } from "./backlinksPageTypes";
import type { BacklinksRowsSortField } from "@/types/schemas/backlinks";
import {
  extractUrlPath,
  formatCompactDate,
  formatDecimal,
  formatNumber,
  truncateMiddle,
} from "./backlinksPageUtils";
import type { DomainRatings } from "./useAhrefsDomainRatings";

/**
 * Row model for the backlinks table. In the one-per-domain view, depth-0 rows
 * are each domain's strongest link and can expand into the domain's remaining
 * links (depth-1) plus a transient status row while they load.
 */
export type BacklinksDisplayRow =
  | {
      kind: "link";
      /** Stable across expanding and collapsing, so a ticked row stays ticked. */
      id: string;
      row: BacklinksRow;
      depth: 0 | 1;
      expandable: boolean;
      expanded: boolean;
    }
  | {
      kind: "status";
      id: string;
      domain: string;
      status: "loading" | "error" | "empty";
    };

function BacklinksSourceLink({
  url,
  maxLength,
  muted = false,
}: {
  url: string;
  maxLength: number;
  muted?: boolean;
}) {
  return (
    <SafeExternalLink
      url={url}
      label={truncateMiddle(extractUrlPath(url), maxLength)}
      className={`inline-flex items-center gap-1 wrap-anywhere underline-offset-4 hover:underline ${muted ? "text-xs text-muted-foreground" : "text-sm"}`}
    />
  );
}

function BacklinkFlags({ row }: { row: BacklinksRow }) {
  return (
    // With no flags the div is empty; the stacked list then shows the dash.
    <div className="flex flex-wrap gap-1 max-xl:empty:before:content-['-']">
      {row.isLost ? <Badge variant="destructive">Lost</Badge> : null}
      {row.isBroken ? <Badge variant="warning">Broken</Badge> : null}
      {row.isDofollow === false ? (
        <Badge variant="outline">Nofollow</Badge>
      ) : null}
      {row.linksCount != null && row.linksCount > 1 ? (
        <Badge variant="outline">{row.linksCount} links</Badge>
      ) : null}
    </div>
  );
}

// Below xl the other columns stack under the source instead of squeezing it
// beside eight columns.
const stacked = { hiddenWhenStacked: true } as const;

function targetLink(row: BacklinksRow) {
  return row.urlTo ? (
    <BacklinksSourceLink url={row.urlTo} maxLength={40} />
  ) : (
    "-"
  );
}

function spamText(row: BacklinksRow) {
  return row.spamScore != null ? (
    Math.round(row.spamScore)
  ) : (
    <span title="Spam score unknown">-</span>
  );
}

function drText(ratings: DomainRatings, row: BacklinksRow) {
  const domain = row.domainFrom?.replace(/^www\./, "");
  const dr = domain ? (ratings[domain] ?? null) : null;
  return dr == null ? "-" : formatDecimal(dr);
}

function Seen({ row }: { row: BacklinksRow }) {
  return (
    <>
      <div>{formatCompactDate(row.firstSeen)}</div>
      {row.lastSeen ? (
        <div className="text-xs text-muted-foreground">
          Last {formatCompactDate(row.lastSeen)}
        </div>
      ) : null}
    </>
  );
}

function StackedValues({
  row,
  ratings,
}: {
  row: BacklinksRow;
  ratings: DomainRatings | null;
}) {
  return (
    <dl className={STACK.xl.list}>
      <dt>Target</dt>
      <dd className={STACKED_FULL}>{targetLink(row)}</dd>
      <dt>Anchor</dt>
      <dd className="wrap-anywhere">
        {row.anchor || "No anchor text"}
        {row.itemType ? <div>{row.itemType}</div> : null}
      </dd>
      <dt>Flags</dt>
      <dd>
        <BacklinkFlags row={row} />
      </dd>
      <dt>Link</dt>
      <dd className="tabular-nums">{formatNumber(row.rank)}</dd>
      <dt>DA</dt>
      <dd className="tabular-nums">{formatNumber(row.domainFromRank)}</dd>
      {ratings ? (
        <>
          <dt>Ahrefs DR</dt>
          <dd className="tabular-nums">{drText(ratings, row)}</dd>
        </>
      ) : null}
      <dt>Spam</dt>
      <dd className="tabular-nums">{spamText(row)}</dd>
      <dt>First Seen</dt>
      <dd>
        <Seen row={row} />
      </dd>
    </dl>
  );
}

function StatusCell({ status }: { status: "loading" | "error" | "empty" }) {
  if (status === "loading") {
    return (
      <span className="flex items-center gap-2 pl-6 text-sm text-muted-foreground">
        <Spinner className="size-3.5" />
        Loading links…
      </span>
    );
  }
  return (
    // Block, so a wrapped line keeps the inset; 26px lines up with the domain
    // name after its toggle (24px button, -4px margin, 6px gap).
    <span className="block pl-6.5 text-sm text-muted-foreground">
      {status === "error"
        ? "Couldn't load this domain's links."
        : "No other links from this domain."}
    </span>
  );
}

function SourceCell({
  displayRow,
  onToggleDomain,
  ratings,
}: {
  displayRow: BacklinksDisplayRow;
  onToggleDomain?: (domain: string) => void;
  ratings: DomainRatings | null;
}) {
  if (displayRow.kind === "status") {
    return <StatusCell status={displayRow.status} />;
  }

  const { row, depth, expandable, expanded } = displayRow;
  if (depth > 0) {
    return (
      <div className="wrap-anywhere pl-6">
        {row.urlFrom ? (
          <BacklinksSourceLink url={row.urlFrom} maxLength={48} muted />
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
        <StackedValues row={row} ratings={ratings} />
      </div>
    );
  }

  const domainLabel = row.domainFrom?.replace(/^www\./, "") ?? "-";
  return (
    <div className="flex items-start gap-1.5 wrap-anywhere">
      {expandable && row.domainFrom && onToggleDomain ? (
        <Button
          variant="ghost"
          size="icon-xs"
          className="-ml-1 shrink-0"
          aria-label={`${expanded ? "Hide" : "Show"} all links from ${domainLabel}`}
          aria-expanded={expanded}
          onClick={() => onToggleDomain(row.domainFrom ?? "")}
        >
          <ChevronRight
            className={`size-4 transition-transform ${expanded ? "rotate-90" : ""}`}
          />
        </Button>
      ) : null}
      <div>
        <div className="font-semibold">{domainLabel}</div>
        {row.urlFrom ? (
          <BacklinksSourceLink url={row.urlFrom} maxLength={48} muted />
        ) : null}
        <StackedValues row={row} ratings={ratings} />
      </div>
    </div>
  );
}

/** Renders nothing for status rows, the link cell otherwise. */
function linkCell(
  render: (row: BacklinksRow) => React.ReactNode,
): (ctx: { row: { original: BacklinksDisplayRow } }) => React.ReactNode {
  return ({ row }) =>
    row.original.kind === "link" ? render(row.original.row) : null;
}

function buildBaseColumns(
  ratings: DomainRatings | null,
  onToggleDomain?: (domain: string) => void,
): ColumnDef<BacklinksDisplayRow>[] {
  return [
    {
      id: "source",
      enableSorting: false,
      header: () => <HelpLabel label="Source" helpText="Page linking to you" />,
      meta: { headerClassName: "min-w-[200px]" },
      cell: ({ row }) => (
        <SourceCell
          displayRow={row.original}
          onToggleDomain={onToggleDomain}
          ratings={ratings}
        />
      ),
    },
    {
      id: "target",
      enableSorting: false,
      header: () => (
        <HelpLabel label="Target" helpText="Destination on your site" />
      ),
      meta: { ...stacked, headerClassName: "min-w-[180px]" },
      cell: linkCell((row) => (
        <div className="wrap-anywhere">{targetLink(row)}</div>
      )),
    },
    {
      id: "anchor",
      enableSorting: false,
      header: () => (
        <HelpLabel label="Anchor" helpText="Text or format of the link" />
      ),
      meta: { ...stacked, headerClassName: "min-w-[150px]" },
      cell: linkCell((row) => (
        <div className="space-y-0.5 wrap-anywhere">
          <span className="text-sm">{row.anchor || "No anchor text"}</span>
          {row.itemType ? (
            <div className="text-xs text-muted-foreground">{row.itemType}</div>
          ) : null}
        </div>
      )),
    },
    {
      id: "flags",
      enableSorting: false,
      header: () => (
        <HelpLabel
          label="Flags"
          helpText="Special backlink attributes, such as lost, broken, nofollow, or multiple links from the same source."
        />
      ),
      meta: { ...stacked, headerClassName: "min-w-[110px]" },
      cell: linkCell((row) => <BacklinkFlags row={row} />),
    },
    {
      id: "rank" satisfies BacklinksRowsSortField,
      accessorFn: (displayRow) =>
        displayRow.kind === "link" ? displayRow.row.rank : null,
      header: ({ column }) => (
        <SortableHeader
          column={column}
          label="Link"
          helpText="Authority of the linking page"
          align="right"
        />
      ),
      sortDescFirst: true,
      meta: stacked,
      cell: linkCell((row) => (
        <div className="text-right tabular-nums text-sm">
          {formatNumber(row.rank)}
        </div>
      )),
    },
    {
      id: "domainRank" satisfies BacklinksRowsSortField,
      accessorFn: (displayRow) =>
        displayRow.kind === "link" ? displayRow.row.domainFromRank : null,
      header: ({ column }) => (
        <SortableHeader
          column={column}
          label="DA"
          helpText="Authority of the linking domain"
          align="right"
        />
      ),
      sortDescFirst: true,
      meta: stacked,
      cell: linkCell((row) => (
        <div className="text-right tabular-nums text-sm">
          {formatNumber(row.domainFromRank)}
        </div>
      )),
    },
    {
      id: "spamScore" satisfies BacklinksRowsSortField,
      accessorFn: (displayRow) =>
        displayRow.kind === "link" ? displayRow.row.spamScore : null,
      header: ({ column }) => (
        <SortableHeader
          column={column}
          label="Spam"
          helpText="Estimated spam risk for this backlink. Higher scores are more likely to be manipulative or low quality."
          align="right"
        />
      ),
      sortDescFirst: true,
      meta: stacked,
      cell: linkCell((row) => (
        <div className="text-right tabular-nums text-sm">{spamText(row)}</div>
      )),
    },
    {
      id: "firstSeen" satisfies BacklinksRowsSortField,
      accessorFn: (displayRow) =>
        displayRow.kind === "link" ? displayRow.row.firstSeen : null,
      header: ({ column }) => (
        <SortableHeader
          column={column}
          label="First Seen"
          helpText="When this link was first discovered by the crawler"
        />
      ),
      sortDescFirst: true,
      meta: stacked,
      cell: linkCell((row) => (
        <div className="whitespace-nowrap text-sm">
          <Seen row={row} />
        </div>
      )),
    },
  ];
}

/**
 * Columns for the backlinks table. When `domainRatings` is provided (the user
 * clicked "Ahrefs DR"), an Ahrefs DR column is inserted after DA; otherwise it
 * stays hidden. DR is loaded client-side from Ahrefs.
 */
export function buildBacklinksColumns(
  domainRatings: DomainRatings | null,
  onToggleDomain?: (domain: string) => void,
): ColumnDef<BacklinksDisplayRow>[] {
  const baseColumns = buildBaseColumns(domainRatings, onToggleDomain);
  if (!domainRatings) return baseColumns;

  const ratings = domainRatings;
  const drColumn: ColumnDef<BacklinksDisplayRow> = {
    id: "ahrefsDr",
    enableSorting: false,
    header: () => (
      <span className="flex w-full justify-end">
        <HelpLabel
          label="Ahrefs DR"
          helpText="Ahrefs Domain Rating (0-100) for the linking domain."
        />
      </span>
    ),
    meta: stacked,
    cell: linkCell((row) => (
      <div className="text-right tabular-nums text-sm">
        {drText(ratings, row)}
      </div>
    )),
  };

  const insertAt =
    baseColumns.findIndex((column) => column.id === "domainRank") + 1;
  return [
    ...baseColumns.slice(0, insertAt),
    drColumn,
    ...baseColumns.slice(insertAt),
  ];
}
