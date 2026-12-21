import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useSetupProgress } from "./useSetupProgress";

/** "Get started" with its "N left" count, first in the menu. Gone once every step is done or skipped. */
export function GetStartedNavItem({
  projectId,
  className,
  activeClassName,
  onClick,
}: {
  projectId: string;
  className: string;
  activeClassName: string;
  onClick?: () => void;
}) {
  const { loaded, openCount } = useSetupProgress(projectId);
  if (!loaded || openCount === 0) return null;
  return (
    <Link
      to="/p/$projectId/get-started"
      params={{ projectId }}
      // Link only appends the active classes, so merge them to win over the base ones.
      inactiveProps={{ className }}
      activeProps={{ className: cn(className, activeClassName) }}
      onClick={onClick}
    >
      Get started
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
        {openCount} left
      </span>
    </Link>
  );
}
