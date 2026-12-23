import { useMemo, useState } from "react";
import { Copy, Download, ExternalLink } from "lucide-react";
import { reverse, sortBy } from "remeda";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { QueryState } from "@/client/components/QueryState";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { buildCsv, type CsvValue } from "@/client/lib/csv";
import { exportRows } from "@/client/lib/exportRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { getRankKeywordHistory } from "@/serverFunctions/rank-tracking";
import type { RankKeywordHistoryPoint } from "@/serverFunctions/rank-tracking";
import { LOCATIONS } from "@/client/features/keywords/locations";
import { formatLocationLabel } from "@/shared/keyword-locations";
import { googleSerpUrl } from "@/shared/google-serp-url";
import { csvChange } from "./RankTrackingTableParts";
import {
  DEVICE_STYLE,
  KeywordTrendHistoryTable,
  type HistoryRow,
} from "./KeywordTrendHistoryTable";
import {
  RankTrendChart,
  TrendEmptyState,
  TrendRangeToggle,
  type TrendSeries,
} from "./RankTrackingTrendChart";
import {
  formatExportTimestamp,
  parseDbTimestamp,
} from "@/client/lib/db-timestamp";

export interface KeywordTrendTarget {
  trackingKeywordId: string;
  keyword: string;
}

export function KeywordTrendModal({
  target,
  projectId,
  configId,
  domain,
  locationCode,
  languageCode,
  locationName,
  serpDepth,
  onClose,
}: {
  target: KeywordTrendTarget;
  projectId: string;
  configId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
  locationName?: string;
  serpDepth: number;
  onClose: () => void;
}) {
  const [sinceDays, setSinceDays] = useState(730);

  const historyQuery = useQuery({
    queryKey: [
      "rankKeywordHistory",
      projectId,
      configId,
      target.trackingKeywordId,
      sinceDays,
    ],
    queryFn: () =>
      getRankKeywordHistory({
        data: {
          projectId,
          configId,
          trackingKeywordId: target.trackingKeywordId,
          sinceDays,
        },
      }),
  });
  const history = historyQuery.data;

  const points = useMemo(() => history ?? [], [history]);
  const devices = useMemo(() => deriveDevices(points), [points]);

  // A single run yields one point per device, so for a both-devices config
  // `points.length` is 2 after one check. The trend only fills in once any one
  // device has 2+ checks, so gate the empty state on the per-device count.
  const maxPerDevice = useMemo(
    () =>
      devices.length === 0
        ? 0
        : Math.max(
            ...devices.map((d) => points.filter((p) => p.device === d).length),
          ),
    [points, devices],
  );

  const series: TrendSeries[] = devices.map((device) => ({
    dataKey: device,
    name: DEVICE_STYLE[device].label,
    color: DEVICE_STYLE[device].color,
    strokeDasharray: "4 3",
  }));

  const chartData = useMemo(
    () => buildChartData(points, serpDepth),
    [points, serpDepth],
  );

  // Keys ("<ts>:<device>") whose plotted point sits in the bottom band because
  // the real position was null — so the tooltip can say "Not found"
  // unambiguously even when a genuine position equals serpDepth.
  const bottomBandKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const p of points) {
      if (p.position === null) {
        keys.add(`${parseDbTimestamp(p.checkedAt).getTime()}:${p.device}`);
      }
    }
    return keys;
  }, [points]);

  const historyRows = useMemo(() => buildHistoryRows(points), [points]);

  const handleCopy = () => {
    void navigator.clipboard.writeText(
      buildCsv(HISTORY_HEADERS, historyRows.map(historyExportRow)),
    );
    toast.success("Copied to clipboard");
    captureClientEvent("rank_tracking:keyword_trend_copy");
  };

  const handleExport = () => {
    void exportRows({
      format: "csv",
      feature: "rank_tracking_keyword_trend",
      headers: HISTORY_HEADERS,
      rows: historyRows.map(historyExportRow),
      filename: `rank-history-${slugify(target.keyword)}`,
    });
    captureClientEvent("rank_tracking:keyword_trend_export");
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-3xl">
        {/* Below sm the buttons go under the title, so the title keeps the dialog's width. */}
        <DialogHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1 wrap-anywhere">
            <DialogTitle>{target.keyword}</DialogTitle>
            <DialogDescription className="text-xs">
              {domain} &middot;{" "}
              {locationName
                ? formatLocationLabel(locationName, 2)
                : (LOCATIONS[locationCode] ?? "US")}{" "}
              &middot; Position over time
            </DialogDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              title="Search this keyword on Google with the tracked language, country, and city"
              render={
                <a
                  href={googleSerpUrl(target.keyword, {
                    locationCode,
                    languageCode,
                    locationName,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <ExternalLink data-icon="inline-start" />
              Open on Google
            </Button>
            <TrendRangeToggle value={sinceDays} onChange={setSinceDays} />
          </div>
        </DialogHeader>

        <QueryState
          query={historyQuery}
          errorFallback="Failed to load keyword history"
          loading={<Skeleton className="h-56 w-full" />}
        >
          {() =>
            maxPerDevice <= 1 ? (
              <TrendEmptyState checks={maxPerDevice} />
            ) : (
              <>
                <RankTrendChart
                  data={chartData}
                  series={series}
                  serpDepth={serpDepth}
                  showBottomBand
                  valueFormatter={(value, item) => {
                    // The payload is the chart row, typed `any` upstream.
                    const row: unknown = item.payload;
                    const checkedAt =
                      typeof row === "object" &&
                      row !== null &&
                      "checkedAt" in row
                        ? row.checkedAt
                        : undefined;
                    return typeof checkedAt === "number" &&
                      typeof item.dataKey === "string" &&
                      bottomBandKeys.has(`${checkedAt}:${item.dataKey}`) ? (
                      <span className="font-normal text-muted-foreground">
                        Not found
                      </span>
                    ) : (
                      String(value)
                    );
                  }}
                />

                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" size="xs" onClick={handleCopy}>
                    <Copy data-icon="inline-start" />
                    Copy
                  </Button>
                  <Button variant="ghost" size="xs" onClick={handleExport}>
                    <Download data-icon="inline-start" />
                    Export CSV
                  </Button>
                </div>

                <KeywordTrendHistoryTable
                  rows={historyRows}
                  showDevice={devices.length > 1}
                />
              </>
            )
          }
        </QueryState>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

function deriveDevices(
  points: RankKeywordHistoryPoint[],
): Array<"desktop" | "mobile"> {
  const present = new Set(points.map((p) => p.device));
  return (["desktop", "mobile"] as const).filter((d) => present.has(d));
}

interface ChartRow extends Record<string, unknown> {
  checkedAt: number;
  desktop?: number;
  mobile?: number;
}

/**
 * Pivot flat rows into chart rows keyed by checkedAt (ms). A null position is
 * plotted at `serpDepth` so it renders inside the muted bottom band and the
 * line connects down to it (a drop), rather than leaving a silent gap.
 */
function buildChartData(
  points: RankKeywordHistoryPoint[],
  serpDepth: number,
): ChartRow[] {
  const byTime = new Map<number, ChartRow>();
  for (const p of points) {
    const ts = parseDbTimestamp(p.checkedAt).getTime();
    const row = byTime.get(ts) ?? { checkedAt: ts };
    row[p.device] = p.position === null ? serpDepth : p.position;
    byTime.set(ts, row);
  }
  return sortBy([...byTime.values()], (row) => row.checkedAt);
}

/**
 * One row per snapshot (newest first) with the previous-check position for the
 * same device, so the Δ column can reuse DeviceRankCell's 4-case logic.
 */
function buildHistoryRows(points: RankKeywordHistoryPoint[]): HistoryRow[] {
  const prevByDevice = new Map<"desktop" | "mobile", number | null>();
  const rows: HistoryRow[] = [];
  // points are oldest-first; walk forward to capture the prior position.
  for (const p of points) {
    const hadPrevious = prevByDevice.has(p.device);
    rows.push({
      device: p.device,
      checkedAt: p.checkedAt,
      position: p.position,
      previousPosition: hadPrevious
        ? (prevByDevice.get(p.device) ?? null)
        : null,
    });
    prevByDevice.set(p.device, p.position);
  }
  return reverse(rows);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const HISTORY_HEADERS = [
  "Date (UTC)",
  "Device",
  "Position",
  "Change vs previous",
];

function historyExportRow(row: HistoryRow): CsvValue[] {
  return [
    formatExportTimestamp(row.checkedAt),
    DEVICE_STYLE[row.device].label,
    row.position ?? "",
    csvChange(row.position, row.previousPosition),
  ];
}
