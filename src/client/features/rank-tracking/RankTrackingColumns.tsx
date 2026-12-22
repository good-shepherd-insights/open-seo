import { useMemo, type MutableRefObject } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Star } from "lucide-react";
import { makeSelectionColumn } from "@/client/components/table/DataTable";
import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";
import { formatLocationLabel } from "@/shared/keyword-locations";
import {
  STACKED,
  STACKED_FULL,
  STACKED_SELECT,
} from "@/client/features/dashboard/cardParts";
import {
  CpcCell,
  DeviceRankCell,
  DeviceUrlCell,
  SerpFeatureTags,
  VolumeCell,
} from "./RankTrackingTableParts";
import type { SelectionAnchor } from "@/client/components/table/tableSelection";

export const RANK_TRACKING_HEADER_CLASS =
  "text-xs uppercase tracking-wide text-muted-foreground";

const RIGHT_ALIGNED = {
  headerClassName: "text-right",
  cellClassName: "text-right tabular-nums",
} as const;

const HEADER_TOOLTIPS: Record<string, string> = {
  keyword: "The search term being tracked in Google",
  volume: "Estimated monthly search volume from Google",
  kd: "Keyword difficulty score (0-100) — higher means harder to rank",
  cpc: "Average cost per click in Google Ads (USD)",
  desktopPosition:
    "Current Google ranking position, showing change from the comparison period",
  mobilePosition:
    "Current Google ranking position, showing change from the comparison period",
  url: "The page on your site that ranks for this keyword",
  serp: "Special result features appearing on the search results page (e.g. AI Overview, People Also Ask)",
};

// Local configs fetch volume scoped to the tracked city, so the header must
// say which number the user is looking at — national volume can overstate
// local demand by orders of magnitude.
function makeVolumeColumn(locationLabel?: string): ColumnDef<RankTrackingRow> {
  return {
    id: "volume",
    accessorFn: (row) => row.searchVolume ?? undefined,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label={locationLabel ? "Local volume" : "Volume"}
        title={
          locationLabel
            ? `Estimated monthly searches in ${locationLabel} from Google Ads`
            : HEADER_TOOLTIPS.volume
        }
        className={RANK_TRACKING_HEADER_CLASS}
        align="right"
      />
    ),
    size: 90,
    cell: ({ getValue }) => (
      <VolumeCell value={getValue<number | undefined>() ?? null} />
    ),
    sortUndefined: "last",
    meta: RIGHT_ALIGNED,
  };
}

const kdColumn: ColumnDef<RankTrackingRow> = {
  id: "kd",
  accessorFn: (row) => row.keywordDifficulty ?? undefined,
  header: ({ column }) => (
    <SortableHeader
      column={column}
      label="KD"
      title={HEADER_TOOLTIPS.kd}
      className={RANK_TRACKING_HEADER_CLASS}
      align="right"
    />
  ),
  size: 70,
  cell: ({ getValue }) => (
    <ScoreBadge value={getValue<number | undefined>() ?? null} />
  ),
  sortUndefined: "last",
  meta: { headerClassName: "text-right", cellClassName: "text-right" },
};

const cpcColumn: ColumnDef<RankTrackingRow> = {
  id: "cpc",
  accessorFn: (row) => row.cpc ?? undefined,
  header: ({ column }) => (
    <SortableHeader
      column={column}
      label="CPC"
      title={HEADER_TOOLTIPS.cpc}
      className={RANK_TRACKING_HEADER_CLASS}
      align="right"
    />
  ),
  size: 80,
  cell: ({ getValue }) => (
    <CpcCell value={getValue<number | undefined>() ?? null} />
  ),
  sortUndefined: "last",
  meta: RIGHT_ALIGNED,
};

// Hidden column. The table always sorts by it first, so pinned keywords stay
// on top and each group keeps the sort the user picked.
export const PINNED_COLUMN_ID = "pinned";

const pinnedColumn: ColumnDef<RankTrackingRow> = {
  id: PINNED_COLUMN_ID,
  accessorFn: (row) => (row.pinned ? 0 : 1),
};

type RankTrackingActions = {
  selectAnchorRef: MutableRefObject<SelectionAnchor | null>;
  onKeywordClick: (row: RankTrackingRow) => void;
  onSetPinned: (vars: { trackingKeywordId: string; pinned: boolean }) => void;
};

// Below sm the table shows only the keyword column; its cell lists every other
// column's value underneath, as the Local keyword table does.
const WIDE_ONLY = "hidden sm:table-cell";

function wideOnly(
  column: ColumnDef<RankTrackingRow>,
): ColumnDef<RankTrackingRow> {
  const cell = column.meta?.cellClassName;
  return {
    ...column,
    meta: {
      ...column.meta,
      headerClassName: `${WIDE_ONLY} ${column.meta?.headerClassName ?? ""}`,
      cellClassName:
        typeof cell === "function"
          ? (row) => `${WIDE_ONLY} ${cell(row) ?? ""}`
          : `${WIDE_ONLY} ${cell ?? ""}`,
    },
  };
}

type StackedValues = {
  device: "desktop" | "mobile";
  domain: string;
  volumeLabel: string;
};

function StackedRowValues({
  row,
  device,
  domain,
  volumeLabel,
  className,
}: StackedValues & { row: RankTrackingRow; className?: string }) {
  const result = row[device];
  return (
    // Shared label width, so values line up on every row; values at one size. The previous rank's
    // fixed table width would leave a gap before the arrow here.
    <dl
      className={`${STACKED} [&_dd_*]:text-xs [&_dd_.w-6]:w-auto ${className ?? ""}`}
    >
      <dt>Position</dt>
      <dd>
        <DeviceRankCell result={result} />
      </dd>
      <dt>URL</dt>
      <dd className={STACKED_FULL}>
        <DeviceUrlCell result={result} domain={domain} />
      </dd>
      <dt>{volumeLabel}</dt>
      <dd>
        <VolumeCell value={row.searchVolume ?? null} />
      </dd>
      <dt>KD</dt>
      <dd>
        <ScoreBadge value={row.keywordDifficulty ?? null} />
      </dd>
      <dt>CPC</dt>
      <dd>
        <CpcCell value={row.cpc ?? null} />
      </dd>
      {result.serpFeatures.length > 0 && (
        <>
          <dt>SERP Features</dt>
          <dd>
            <SerpFeatureTags features={result.serpFeatures} />
          </dd>
        </>
      )}
    </dl>
  );
}

function makeKeywordColumn(
  actions: RankTrackingActions | undefined,
  stacked: StackedValues,
): ColumnDef<RankTrackingRow> {
  return {
    id: "keyword",
    accessorKey: "keyword",
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Keyword"
        title={HEADER_TOOLTIPS.keyword}
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    cell: ({ row }) => {
      // Inside the text's own line box, so it sits right after the last word.
      const badge = row.original.matchCase && (
        <>
          {/* "Aa" means nothing read aloud, so screen readers get the tooltip's words. */}
          <Badge
            variant="secondary"
            size="sm"
            className="ml-1.5 cursor-help align-middle"
            title="Tracked exactly as typed, not lowercased"
            aria-hidden
          >
            Aa
          </Badge>
          <span className="sr-only">
            {" "}
            Tracked exactly as typed, not lowercased
          </span>
        </>
      );
      return actions ? (
        <>
          {/* The minimum keeps long keywords to a few lines on wider screens; phones keep the pin on the first line. */}
          <div className="flex items-start gap-1.5 sm:min-w-60 sm:items-center">
            <PinButton
              pinned={row.original.pinned}
              onClick={() =>
                actions.onSetPinned({
                  trackingKeywordId: row.original.trackingKeywordId,
                  pinned: !row.original.pinned,
                })
              }
            />
            <button
              type="button"
              className="text-left font-medium decoration-dotted underline-offset-2 hover:underline"
              onClick={() => actions.onKeywordClick(row.original)}
              title="View position history"
            >
              {row.original.keyword}
              {badge}
            </button>
          </div>
          {/* 7.5 = the pin's 24px plus the 6px gap: labels start on the keyword's left edge. */}
          <StackedRowValues
            row={row.original}
            {...stacked}
            className="ml-7.5"
          />
        </>
      ) : (
        <>
          <span className="block font-medium sm:min-w-60">
            {row.original.keyword}
            {badge}
          </span>
          <StackedRowValues row={row.original} {...stacked} />
        </>
      );
    },
    sortingFn: "alphanumeric",
  };
}

function PinButton({
  pinned,
  onClick,
}: {
  pinned: boolean;
  onClick: () => void;
}) {
  const label = pinned ? "Unpin keyword" : "Pin keyword to top";
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pinned}
      title={label}
      className={pinned ? "text-foreground" : "text-muted-foreground"}
    >
      <Star className={pinned ? "fill-current" : undefined} />
    </Button>
  );
}

function makeDeviceColumn(
  device: "desktop" | "mobile",
): ColumnDef<RankTrackingRow> {
  const id = device === "desktop" ? "desktopPosition" : "mobilePosition";
  return {
    id,
    accessorFn: (row) => row[device].position ?? undefined,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Position"
        title={HEADER_TOOLTIPS[id]}
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    size: 120,
    maxSize: 140,
    cell: ({ row }) => <DeviceRankCell result={row.original[device]} />,
    sortUndefined: "last",
  };
}

function makeUrlColumn(
  device: "desktop" | "mobile",
  domain: string,
): ColumnDef<RankTrackingRow> {
  return {
    id: device === "desktop" ? "desktopUrl" : "mobileUrl",
    enableSorting: false,
    header: () => (
      <span
        className="cursor-help text-xs font-medium tracking-wide uppercase text-muted-foreground"
        title={HEADER_TOOLTIPS.url}
      >
        URL
      </span>
    ),
    size: 240,
    cell: ({ row }) => (
      <DeviceUrlCell result={row.original[device]} domain={domain} />
    ),
  };
}

function makeSerpColumn(
  device: "desktop" | "mobile",
): ColumnDef<RankTrackingRow> {
  return {
    id: device === "desktop" ? "desktopSerp" : "mobileSerp",
    enableSorting: false,
    header: () => (
      <span
        className="cursor-help text-xs font-medium tracking-wide uppercase text-muted-foreground"
        title={HEADER_TOOLTIPS.serp}
      >
        SERP Features
      </span>
    ),
    cell: ({ row }) => {
      const features = row.original[device].serpFeatures;
      if (features.length === 0) return null;
      return <SerpFeatureTags features={features} />;
    },
  };
}

/** Without `actions` the table is read-only: no selection, pins or history. */
export function useRankTrackingColumns(options: {
  showDesktop: boolean;
  showMobile: boolean;
  domain: string;
  actions?: RankTrackingActions;
  locationName?: string | null;
}): ColumnDef<RankTrackingRow>[] {
  const { showDesktop, showMobile, domain, actions, locationName } = options;
  const locationLabel = locationName
    ? formatLocationLabel(locationName, 2)
    : undefined;
  return useMemo(() => {
    const cols: ColumnDef<RankTrackingRow>[] = [];
    if (showDesktop) {
      cols.push(makeDeviceColumn("desktop"));
      cols.push(makeUrlColumn("desktop", domain));
    }
    if (showMobile) {
      cols.push(makeDeviceColumn("mobile"));
      cols.push(makeUrlColumn("mobile", domain));
    }
    cols.push(makeVolumeColumn(locationLabel), kdColumn, cpcColumn);
    if (showDesktop) {
      cols.push(makeSerpColumn("desktop"));
    }
    if (showMobile) {
      cols.push(makeSerpColumn("mobile"));
    }
    // The widget shows one device at a time, so the stacked list follows it.
    const keyword = makeKeywordColumn(actions, {
      device: showDesktop ? "desktop" : "mobile",
      domain,
      volumeLabel: locationLabel ? "Local volume" : "Volume",
    });
    return actions
      ? [
          pinnedColumn,
          {
            ...makeSelectionColumn<RankTrackingRow>(actions.selectAnchorRef),
            meta: STACKED_SELECT,
          },
          keyword,
          ...cols.map(wideOnly),
        ]
      : [pinnedColumn, keyword, ...cols.map(wideOnly)];
  }, [showDesktop, showMobile, domain, actions, locationLabel]);
}
