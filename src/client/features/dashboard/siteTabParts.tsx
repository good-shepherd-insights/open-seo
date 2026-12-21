import { Link } from "@tanstack/react-router";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
export function Freshness({
  stale,
  refreshError,
}: {
  fetchedAt: string;
  stale: boolean;
  refreshError: string | null;
}) {
  if (!stale && !refreshError) return null;
  return (
    <p role="status" className="text-xs text-muted-foreground">
      Showing saved results
      {refreshError
        ? ` · ${getStandardErrorMessage(new Error(refreshError), "Could not update. Showing saved results.")}`
        : ""}
      {refreshError === "INSUFFICIENT_CREDITS" ? (
        <Link
          to="/billing"
          className="ml-2 text-foreground underline underline-offset-4 hover:decoration-2"
        >
          Add credits
        </Link>
      ) : null}
    </p>
  );
}
