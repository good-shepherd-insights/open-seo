import { useId, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";

// Focus frame for help triggers: an outline 2px clear of the text, so focus never moves layout.
export const HELP_FOCUS =
  "focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * A label with a help tooltip, for table headers and stat labels. The trigger
 * is a button, so the help opens from the keyboard (focus, Enter or Space).
 * Sort headers don't use it: SortableHeader makes its sort button the trigger.
 */
export function HelpLabel({
  label,
  helpText,
}: {
  label: string;
  helpText: string;
}) {
  const [open, setOpen] = useState(false);
  const helpId = useId();
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        delay={150}
        render={<button type="button" />}
        // preflight clears the button's box and font; these undo the rest of its UA styles.
        className={`[text-align:inherit] [text-transform:inherit] ${HELP_FOCUS}`}
        onClick={() => setOpen(true)}
        closeOnClick={false}
        // base-ui's tooltip does not link its popup, so the trigger does while it is open.
        aria-describedby={open ? helpId : undefined}
      >
        {label}
      </TooltipTrigger>
      <TooltipContent id={helpId}>{helpText}</TooltipContent>
    </Tooltip>
  );
}
