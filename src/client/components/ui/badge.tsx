import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-2.5 text-[0.78125rem] leading-[1.3] font-semibold whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-foreground text-background [a]:hover:bg-foreground/85",
        /** A quiet label, such as "Paid plan", that should not shout. */
        soft: "bg-(--pill-neutral-bg) text-(--pill-neutral-fg)",
        /** The four status pills: neutral, failed, done, waiting. */
        secondary: "bg-(--pill-neutral-bg) text-(--pill-neutral-fg)",
        destructive:
          "bg-(--pill-failed-bg) text-(--pill-failed-fg) focus-visible:ring-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        success: "bg-(--pill-done-bg) text-(--pill-done-fg)",
        warning: "bg-(--pill-waiting-bg) text-(--pill-waiting-fg)",
        info: "bg-(--pill-neutral-bg) text-(--pill-neutral-fg)",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-foreground underline underline-offset-4",
      },
      size: {
        default: "",
        sm: "h-5 px-2 text-[0.6875rem]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant, size }), className),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
