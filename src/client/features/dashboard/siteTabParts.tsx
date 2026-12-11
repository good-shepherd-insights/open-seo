import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { safeHttpUrl } from "@/shared/safe-url";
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
        <Link to="/billing" className="ml-2 text-primary underline">
          Add credits
        </Link>
      ) : null}
    </p>
  );
}

export function ExternalPage({
  url,
  label,
}: {
  url: string | null;
  label?: string | null;
}) {
  const href = safeHttpUrl(url);
  return href ? (
    <a
      className="block max-w-80 truncate text-primary hover:underline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={url ?? undefined}
    >
      {label || url}
    </a>
  ) : (
    <span>{label || "—"}</span>
  );
}
