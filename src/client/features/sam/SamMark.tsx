import { cn } from "cn";

/**
 * SAM's mark: a route between two waypoints, the start dot (your site
 * today) and the amber goal. Ink tile in light mode, light tile in dark.
 * Only for SAM: never as decoration elsewhere.
 */
export function SamMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
    >
      <rect width="24" height="24" rx="7" fill="var(--foreground)" />
      <path
        d="M6.5 17.5 C 6.5 11.5, 17.5 12.5, 17.5 6.5"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="6.5" cy="17.5" r="2.3" fill="var(--card)" />
      <circle cx="17.5" cy="6.5" r="2.9" fill="var(--primary)" />
    </svg>
  );
}
