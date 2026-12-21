function scoreTierClass(value: number | null): string {
  if (value == null) return "bg-(--pill-neutral-bg) text-(--pill-neutral-fg)";
  if (value <= 35) return "bg-(--pill-done-bg) text-(--pill-done-fg)";
  if (value <= 65) return "bg-(--pill-waiting-bg) text-(--pill-waiting-fg)";
  return "bg-(--pill-failed-bg) text-(--pill-failed-fg)";
}

/** Keyword difficulty (0-100) as a pill: easy, medium or hard. */
export function ScoreBadge({ value }: { value: number | null }) {
  return (
    <span
      className={`${scoreTierClass(value)} inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2.5 text-[12.5px] leading-none font-semibold tabular-nums`}
    >
      {value ?? "-"}
    </span>
  );
}
