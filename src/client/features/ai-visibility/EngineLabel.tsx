import { cn } from "cn";
import { AI_ENGINE_LABELS, type AiEngine } from "@/shared/ai-visibility";
import { EngineIcon } from "./EngineIcon";

export function EngineLabel({
  engine,
  label = AI_ENGINE_LABELS[engine],
  className,
}: {
  engine: AiEngine;
  label?: string;
  /** Merged over the defaults with cn, e.g. to let a long name wrap. */
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap align-middle",
        className,
      )}
    >
      <EngineIcon
        engine={engine}
        className="size-4 shrink-0"
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
