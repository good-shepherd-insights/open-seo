import * as React from "react";
import { cn } from "cn";

function Card({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "sm" | "default" | "lg" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-[1.25rem] border border-border bg-card py-(--card-spacing) text-sm text-card-foreground [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=lg]:gap-5 data-[size=lg]:[--card-spacing:--spacing(7)] data-[size=sm]:rounded-xl data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-[1.25rem] *:[img:last-child]:rounded-b-[1.25rem]",
        className,
      )}
      {...props}
    />
  );
}

// Title, action, then description. The action wraps under the title, at its
// left edge when the title would get under 10rem beside it, so a title never
// stacks a word per line.
// --card-action-ink is the tallest visible control in the action: 44px for a
// filled or bordered button, 34px for another control (a segmented toggle is
// 34px; an icon link is less and centres in it), 24px for a pill, else 20px.
// Ghost and link buttons are made 44px and pulled in to their 20px label.
// (Ask is 44px on touch at its source, so there this only pulls it in.)
// CardAction centres on the title's 24px first line with the variable, and the
// row gap puts a wrapped action's ink 12px under the title's, the same as
// between wrapped rows. The description stays 4px under the title. A ghost or
// link label ends on the content edge.
function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header flex flex-wrap items-start gap-x-3 gap-y-1 rounded-t-xl border-border px-(--card-spacing) [.border-b]:pb-(--card-spacing) [--card-action-ink:max(20px,var(--card-ink-pill,0px),var(--card-ink-link,0px),var(--card-ink-box,0px))] [&:has(>[data-slot=card-action]>[data-slot=badge])]:[--card-ink-pill:24px] [&:has(>[data-slot=card-action]>:not([data-variant],[data-slot=badge]))]:[--card-ink-link:34px] [&:has(>[data-slot=card-action]>[data-button]:is([data-variant=default],[data-variant=ink],[data-variant=outline],[data-variant=secondary],[data-variant=destructive]))]:[--card-ink-box:44px] has-[>[data-slot=card-action]:not(:empty)]:gap-y-[calc(12px-(1.5rem-var(--card-action-ink))/2)] [&:has(>[data-slot=card-action]:not(:empty))>[data-slot=card-description]]:mt-[calc((1.5rem-var(--card-action-ink))/2-8px)] [&>[data-slot=card-action]]:self-start [&>[data-slot=card-action]>:is([data-variant=ghost],[data-variant=link])]:-my-3 [&>[data-slot=card-action]>:is([data-variant=ghost],[data-variant=link])]:h-11 [&>[data-slot=card-action]>:is([data-variant=ghost],[data-variant=link]).px-3:last-child]:-mr-3 [&>[data-slot=card-action]>:is([data-variant=ghost],[data-variant=link]).px-5:last-child]:-mr-5",
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "min-w-[min(100%,10rem)] grow basis-[min-content] text-[17px] leading-6 font-semibold tracking-[-0.01em] group-data-[size=sm]/card:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn(
        "order-last basis-full text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

// Sized by CardHeader's --card-action-ink. A filled or bordered button keeps
// its bottom 10px, so its border gets the card's padding below it.
function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "my-[calc((1.5rem-var(--card-action-ink))/2)] flex min-h-(--card-action-ink) flex-wrap items-center gap-x-3 gap-y-3 empty:hidden has-[>[data-button]:is([data-variant=default],[data-variant=ink],[data-variant=outline],[data-variant=secondary],[data-variant=destructive])]:mb-0",
        className,
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-xl border-t border-border bg-muted/50 p-(--card-spacing)",
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
};
