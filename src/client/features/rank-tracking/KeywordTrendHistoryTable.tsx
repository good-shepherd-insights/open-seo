import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { cn } from "cn";
import { STACK } from "@/client/components/table/stacked";
import { formatRunDay } from "@/client/lib/db-timestamp";
import { DeviceRankCell } from "./RankTrackingTableParts";

export const DEVICE_STYLE: Record<
  "desktop" | "mobile",
  { label: string; color: string }
> = {
  desktop: { label: "Desktop", color: "#2563eb" },
  mobile: { label: "Mobile", color: "#e69f00" },
};

export interface HistoryRow {
  device: "desktop" | "mobile";
  checkedAt: string;
  position: number | null;
  previousPosition: number | null;
}

/** The keyword trend dialog's list of checks, newest first. */
export function KeywordTrendHistoryTable({
  rows,
  showDevice,
}: {
  rows: HistoryRow[];
  showDevice: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <Table containerClassName="max-h-64">
        <TableHeader className="sticky top-0 z-10 bg-popover">
          <TableRow>
            <TableHead className={STACK.sm.inset}>Date</TableHead>
            {showDevice && (
              <TableHead className={STACK.sm.column}>Device</TableHead>
            )}
            <TableHead className={STACK.sm.column}>Position</TableHead>
            <TableHead className={STACK.sm.column}>
              Δ vs previous check
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, idx) => {
            // No prior ranking to compare against (first check, or the
            // previous check was unranked): show the lone position as a
            // centered neutral pill so it doesn't look like a stray number
            // next to the "before → after" rows.
            const noPrevious =
              r.position !== null && r.previousPosition === null;
            // One markup for each column and its phone entry.
            const position =
              r.position === null ? (
                <Tooltip>
                  <TooltipTrigger
                    delay={150}
                    render={
                      <span className="cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-2" />
                    }
                  >
                    Not found
                  </TooltipTrigger>
                  <TooltipContent>
                    Not ranking, or incomplete results
                  </TooltipContent>
                </Tooltip>
              ) : (
                <span className="tabular-nums text-sm">{r.position}</span>
              );
            const change = noPrevious ? (
              // Invisible placeholders matching the "before → after"
              // layout so the lone pill lines up under the position
              // badge column instead of floating; the stacked list
              // below sm has no column to line up with. The pill and
              // align-middle match DeviceRankCell's first check.
              <span className="inline-flex items-center gap-1.5 align-middle">
                <span className="w-6 max-sm:hidden" aria-hidden />
                <span aria-hidden className="opacity-0 max-sm:hidden">
                  →
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 tabular-nums text-xs font-semibold text-muted-foreground">
                  {r.position}
                </span>
              </span>
            ) : (
              <DeviceRankCell
                result={{
                  position: r.position,
                  previousPosition: r.previousPosition,
                  rankingUrl: null,
                  serpFeatures: [],
                  checkedAt: r.checkedAt,
                }}
              />
            );
            return (
              <TableRow key={`${r.device}-${r.checkedAt}-${idx}`}>
                <TableCell className={`text-xs ${STACK.sm.inset}`}>
                  <span className="whitespace-nowrap">
                    {formatRunDay(r.checkedAt)}
                  </span>
                  {/* Below sm the other columns stack under the date instead of hiding. Labels
                      take their own width; values at one size start at the label edge (the change's
                      fixed previous-rank width is for the column; DeviceRankCell is shared, so it is
                      undone here as StackedRowValues does). */}
                  <dl
                    className={cn(
                      STACK.sm.list,
                      "grid-cols-[auto_1fr] whitespace-nowrap [&_dd_*]:text-xs [&_dd_.w-6]:w-auto",
                    )}
                  >
                    {showDevice && (
                      <>
                        <dt>Device</dt>
                        <dd>{DEVICE_STYLE[r.device].label}</dd>
                      </>
                    )}
                    <dt>Position</dt>
                    <dd>{position}</dd>
                    <dt>Δ vs previous check</dt>
                    <dd>{change}</dd>
                  </dl>
                </TableCell>
                {showDevice && (
                  <TableCell className={`text-xs ${STACK.sm.column}`}>
                    {DEVICE_STYLE[r.device].label}
                  </TableCell>
                )}
                <TableCell className={STACK.sm.column}>{position}</TableCell>
                <TableCell className={STACK.sm.column}>{change}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
