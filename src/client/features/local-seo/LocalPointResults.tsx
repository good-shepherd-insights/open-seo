import type { getLocalScan } from "@/serverFunctions/local-seo";
import { EmptyState } from "@/client/components/EmptyState";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { type DistanceUnit, formatDistance } from "@/shared/distance-unit";
import {
  formatRating,
  LocalPointStatus,
  localPointOffsetKm,
} from "@/shared/local-seo";
import type { LocalGridDisplayPoint } from "./LocalRankGrid";
import { useDistanceUnit } from "./useDistanceUnit";

type PointResult = Awaited<ReturnType<typeof getLocalScan>>["results"][number];

export function LocalPointResults({
  point,
  results,
  cid,
  placeId,
  center,
}: {
  point: LocalGridDisplayPoint;
  results: PointResult[];
  cid: string | null;
  placeId: string | null;
  /** The center of this check's grid. The tracker's center can move later. */
  center: { latitude: number; longitude: number };
}) {
  const unit = useDistanceUnit();
  return (
    <Card className="h-full min-h-0 min-w-0 gap-0 overflow-hidden py-0 shadow-none">
      <CardHeader className="shrink-0 px-4 py-3">
        <CardTitle className="text-sm">Results</CardTitle>
        <CardDescription>{searchedFrom(point, center, unit)}</CardDescription>
      </CardHeader>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-border">
        {point.status !== LocalPointStatus.Completed ? (
          <EmptyState
            variant="plain"
            title={
              point.status === LocalPointStatus.Pending
                ? "Search pending"
                : "Search failed"
            }
            description={
              point.status === LocalPointStatus.Pending
                ? "The saved scan will update when results arrive."
                : "This point has no ranking result. Other points remain available."
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            variant="plain"
            title="No listings returned"
            description="Google Maps returned no businesses at this coordinate."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Business</TableHead>
                <TableHead className="text-right">Reviews</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((result) => (
                <TableRow
                  key={result.id}
                  data-state={
                    (cid != null && result.cid === cid) ||
                    (placeId != null && result.placeId === placeId)
                      ? "selected"
                      : undefined
                  }
                >
                  <TableCell className="tabular-nums">{result.rank}</TableCell>
                  <TableCell>
                    <p className="font-medium wrap-anywhere">{result.title}</p>
                    <p className="text-xs wrap-anywhere text-muted-foreground">
                      {result.address}
                    </p>
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    <p>
                      {result.rating == null
                        ? "—"
                        : `${formatRating(result.rating)} ★`}
                    </p>
                    {result.reviews != null ? (
                      <p className="text-muted-foreground">
                        {result.reviews.toLocaleString()}
                      </p>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Card>
  );
}

/** Where a point's search ran, e.g. "Searched 2 km north, 2 km west of the center". */
function searchedFrom(
  point: LocalGridDisplayPoint,
  center: { latitude: number; longitude: number },
  unit: DistanceUnit,
) {
  const { north, east } = localPointOffsetKm(center, point);
  const parts = [
    north &&
      `${formatDistance(Math.abs(north), unit)} ${north > 0 ? "north" : "south"}`,
    east &&
      `${formatDistance(Math.abs(east), unit)} ${east > 0 ? "east" : "west"}`,
  ].filter(Boolean);
  return parts.length
    ? `Searched ${parts.join(", ")} of the center`
    : "Searched from the center";
}
