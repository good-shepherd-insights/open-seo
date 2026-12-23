import { ArrowDown, ArrowUp } from "lucide-react";
import { useId, useState } from "react";
import { HELP_FOCUS } from "@/client/components/HelpLabel";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";

type SortableColumn = {
  getIsSorted: () => false | "asc" | "desc";
  getToggleSortingHandler: () => ((event: unknown) => void) | undefined;
};

export function SortableHeader({
  column,
  label,
  helpText,
  title,
  align,
  className,
}: {
  column: SortableColumn;
  label: string;
  helpText?: string;
  /** Native tooltip, for tables that don't use the floating help label. */
  title?: string;
  align?: "left" | "right";
  className?: string;
}) {
  const sorted = column.getIsSorted();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const arrow =
    sorted === "asc" ? (
      <ArrowUp className="size-3 shrink-0" />
    ) : sorted === "desc" ? (
      <ArrowDown className="size-3 shrink-0" />
    ) : null;
  const buttonProps = {
    type: "button" as const,
    className: `inline-flex items-center gap-1 font-medium transition-colors hover:text-foreground ${HELP_FOCUS} ${className ?? ""}`,
    onClick: column.getToggleSortingHandler(),
    title,
    // The arrow is the only sign of the sort, so its state is spoken too.
    "aria-label": `Sort by ${label}${sorted ? `, sorted ${sorted === "asc" ? "ascending" : "descending"}` : ""}`,
    "aria-pressed": !!sorted,
  };
  // With help, the sort button is the help trigger too: one focusable control, no button inside a button.
  const content = helpText ? (
    <Tooltip open={helpOpen} onOpenChange={setHelpOpen}>
      <TooltipTrigger
        delay={150}
        render={<button {...buttonProps} />}
        aria-describedby={helpOpen ? helpId : undefined}
      >
        {label}
        {arrow}
      </TooltipTrigger>
      <TooltipContent id={helpId}>{helpText}</TooltipContent>
    </Tooltip>
  ) : (
    <button {...buttonProps}>
      {label}
      {arrow}
    </button>
  );

  if (align === "right") {
    return <span className="flex w-full justify-end">{content}</span>;
  }

  return content;
}
