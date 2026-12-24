import { createColumnHelper } from "@tanstack/react-table";
import type { OnChangeFn, SortingState } from "@tanstack/react-table";
import { useMemo } from "react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  DataTable,
  makeSelectionColumn,
  useDataTable,
  useSelectionAnchor,
  type DataTableFrameProps,
} from "@/client/components/table/DataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { HelpLabel } from "@/client/components/HelpLabel";
import { STACK } from "@/client/components/table/stacked";
import type { ReferringDomainRow } from "./backlinksPageTypes";
import type { ReferringDomainsSortField } from "@/types/schemas/backlinks";
import {
  formatCompactDate,
  formatDecimal,
  formatNumber,
} from "./backlinksPageUtils";
import type { DomainRatings } from "./useAhrefsDomainRatings";
import {
  DisavowSelection,
  spamRowSelection,
  useDisavowSelection,
} from "./DisavowSelection";

const columnHelper = createColumnHelper<ReferringDomainRow>();
// Below lg the numbers stack under the domain instead of squeezing it beside
// seven columns.
const stacked = { hiddenWhenStacked: true } as const;

function drText(ratings: DomainRatings, domain: string | null) {
  const dr = domain ? (ratings[domain] ?? null) : null;
  return dr == null ? "-" : formatDecimal(dr);
}

function issues(row: ReferringDomainRow) {
  return (
    <>
      <div>Broken links: {formatNumber(row.brokenBacklinks)}</div>
      <div className="text-muted-foreground">
        Broken pages: {formatNumber(row.brokenPages)}
      </div>
    </>
  );
}

function domainColumn(ratings: DomainRatings | null) {
  return columnHelper.accessor("domain", {
    id: "domain" satisfies ReferringDomainsSortField,
    meta: { cellClassName: "font-medium wrap-anywhere" },
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Domain"
        helpText="The referring site linking to your target."
      />
    ),
    cell: ({ getValue, row }) => {
      const domain = getValue();
      const values = row.original;
      return (
        <>
          {domain ? (
            <SafeExternalLink
              url={getDomainWebsiteHref(domain)}
              label={domain}
              className="inline-flex items-center gap-1 wrap-anywhere text-foreground underline underline-offset-4 hover:decoration-2"
            />
          ) : (
            "-"
          )}
          <dl className={STACK.lg.list}>
            <dt>Backlinks</dt>
            <dd className="tabular-nums">{formatNumber(values.backlinks)}</dd>
            <dt>Referring Pages</dt>
            <dd className="tabular-nums">
              {formatNumber(values.referringPages)}
            </dd>
            <dt>Rank</dt>
            <dd className="tabular-nums">{formatNumber(values.rank)}</dd>
            {ratings ? (
              <>
                <dt>Ahrefs DR</dt>
                <dd className="tabular-nums">{drText(ratings, domain)}</dd>
              </>
            ) : null}
            <dt>Spam</dt>
            <dd className="tabular-nums">{formatDecimal(values.spamScore)}</dd>
            <dt>First Seen</dt>
            <dd>{formatCompactDate(values.firstSeen)}</dd>
            <dt>Issues</dt>
            <dd>{issues(values)}</dd>
          </dl>
        </>
      );
    },
  });
}

const baseColumns = [
  columnHelper.accessor("backlinks", {
    id: "backlinks" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Backlinks"
        helpText="Total backlinks found from this domain."
      />
    ),
    cell: ({ getValue }) => formatNumber(getValue()),
    sortDescFirst: true,
    meta: stacked,
  }),
  columnHelper.accessor("referringPages", {
    id: "referringPages" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Referring Pages"
        helpText="Unique pages on this domain that link to your target."
      />
    ),
    cell: ({ getValue }) => formatNumber(getValue()),
    sortDescFirst: true,
    meta: stacked,
  }),
  columnHelper.accessor("rank", {
    id: "rank" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Rank"
        helpText="Authority score for the referring domain."
      />
    ),
    cell: ({ getValue }) => formatNumber(getValue()),
    sortDescFirst: true,
    meta: stacked,
  }),
  columnHelper.accessor("spamScore", {
    id: "spamScore" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Spam"
        helpText="Spam risk score for this referring domain."
      />
    ),
    cell: ({ getValue }) => formatDecimal(getValue()),
    sortDescFirst: true,
    meta: stacked,
  }),
  columnHelper.accessor("firstSeen", {
    id: "firstSeen" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="First Seen"
        helpText="When this domain was first discovered linking to your target."
      />
    ),
    cell: ({ getValue }) => formatCompactDate(getValue()),
    sortDescFirst: true,
    meta: { ...stacked, cellClassName: "whitespace-nowrap" },
  }),
  columnHelper.accessor("brokenBacklinks", {
    id: "brokenBacklinks" satisfies ReferringDomainsSortField,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Issues"
        helpText="Broken link and broken page counts tied to this domain."
      />
    ),
    cell: ({ row }) => (
      <div className="text-sm whitespace-nowrap">{issues(row.original)}</div>
    ),
    sortDescFirst: true,
    meta: stacked,
  }),
];

/**
 * Columns for the referring domains table. When `domainRatings` is provided
 * (the user clicked "Ahrefs DR"), an Ahrefs DR column is inserted after Rank;
 * otherwise it stays hidden. DR is loaded client-side from Ahrefs.
 */
function buildReferringDomainColumns(domainRatings: DomainRatings | null) {
  const domain = domainColumn(domainRatings);
  if (!domainRatings) return [domain, ...baseColumns];

  const ratings = domainRatings;
  const drColumn = columnHelper.display({
    id: "ahrefsDr",
    header: () => (
      <HelpLabel
        label="Ahrefs DR"
        helpText="Ahrefs Domain Rating (0-100) for this referring domain."
      />
    ),
    cell: ({ row }) => drText(ratings, row.original.domain),
    meta: stacked,
  });

  const insertAt = baseColumns.findIndex((column) => column.id === "rank") + 1;
  return [
    domain,
    ...baseColumns.slice(0, insertAt),
    drColumn,
    ...baseColumns.slice(insertAt),
  ];
}

function getDomainWebsiteHref(domain: string) {
  try {
    return new URL(domain).toString();
  } catch {
    return `https://${domain}`;
  }
}

export function ReferringDomainsTable({
  rows,
  domainRatings,
  sorting,
  onSortingChange,
  target,
  footer,
  ...frame
}: DataTableFrameProps & {
  rows: ReferringDomainRow[];
  domainRatings: DomainRatings | null;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  /** The searched site, for the disavow file. */
  target: string;
}) {
  const selectAnchorRef = useSelectionAnchor();
  const columns = useMemo(
    () => [
      makeSelectionColumn<ReferringDomainRow>(
        selectAnchorRef,
        (row) => `Select ${row.original.domain ?? "domain"}`,
      ),
      ...buildReferringDomainColumns(domainRatings),
    ],
    [domainRatings, selectAnchorRef],
  );
  const disavow = useDisavowSelection(rows, () =>
    // TanStack's default row ids are the row indexes.
    spamRowSelection(
      rows,
      (_, index) => String(index),
      (row) => row.spamScore,
    ),
  );

  const table = useDataTable({
    data: rows,
    columns,
    state: { sorting, rowSelection: disavow.rowSelection },
    onSortingChange,
    onRowSelectionChange: disavow.onRowSelectionChange,
    enableRowSelection: true,
    manualSorting: true,
  });
  const selected = table.getSelectedRowModel().rows.map(({ original }) => ({
    domain: original.domain,
    spamScore: original.spamScore,
    rank: original.rank,
  }));

  return (
    <DataTable
      table={table}
      empty={{ title: "No referring domains found for this target." }}
      stackAt="lg"
      footer={
        <>
          {footer}
          <DisavowSelection
            selected={selected}
            open={disavow.open}
            onOpenChange={disavow.setOpen}
            onClear={disavow.clear}
            target={target}
          />
        </>
      }
      {...frame}
    />
  );
}
