import type { ComponentProps, ReactNode } from "react";
import { createLink } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { cn } from "cn";
import { useAnalyzeWithSam } from "@/client/features/sam/SamInsight";
import {
  SamFinding,
  type SamFindingProp,
} from "@/client/features/sam/SamFinding";

/**
 * The page title, with an optional subtitle and actions on the right. A
 * `backLink` (a `BackLink` or `BackButton`) sits above the title.
 */
export function PageHeader({
  title,
  description,
  actions: ownActions,
  backLink,
  sam,
  finding,
}: {
  title: ReactNode;
  /** A subtitle, or metadata such as a `<dl>`. */
  description?: ReactNode;
  actions?: ReactNode;
  backLink?: ReactNode;
  /** Offers "Analyze with SAM" for what the page shows, under this name. */
  sam?: string;
  /** SAM's one line for the page, from its saved data; needs `sam`. */
  finding?: SamFindingProp;
}) {
  // A page without `sam` still calls the hook and shows neither part.
  const analyze = useAnalyzeWithSam(sam ?? "");
  // With a finding, SAM sits in the tray under the title, not a button.
  const tray =
    sam && finding?.result ? (
      <SamFinding
        card={sam}
        finding={finding}
        onAsk={(question) => analyze.ask(sam, question)}
        page
      />
    ) : null;
  const samButton = sam && !tray ? analyze.button : null;
  const actions =
    samButton || ownActions ? (
      <>
        {samButton}
        {ownActions}
      </>
    ) : null;
  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <div className="text-[15px] text-(--body)">{description}</div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
  const insight = sam ? analyze.insight : null;
  if (!backLink && !insight && !tray) return header;
  return (
    <div className="space-y-3">
      {backLink}
      {header}
      {tray}
      {insight}
    </div>
  );
}

/** The heading of one section on a page, with an optional hint and action. */
export function SectionHeader({
  title,
  hint,
  action,
  sam,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  /** Offers "Analyze with SAM" for this section, under this name. */
  sam?: string;
}) {
  // A section without `sam` still calls the hook and shows neither part.
  const analyze = useAnalyzeWithSam(sam ?? "");
  const samButton = sam ? analyze.button : null;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
            {title}
          </h2>
          {hint ? (
            <p className="text-[13px] text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {samButton || action ? (
          <div className="flex shrink-0 items-center gap-3">
            {samButton}
            {action}
          </div>
        ) : null}
      </div>
      {sam ? analyze.insight : null}
    </>
  );
}

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground";

function BackLinkAnchor({
  className,
  children,
  ...props
}: ComponentProps<"a">) {
  return (
    <a {...props} className={cn(BACK_LINK_CLASS, className)}>
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </a>
  );
}

/** A router link back to the parent page, with a chevron before its label. */
export const BackLink = createLink(BackLinkAnchor);

/** `BackLink` for a page whose way back is a callback, not a route. */
export function BackButton({
  className,
  children,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(BACK_LINK_CLASS, "cursor-pointer", className)}
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </button>
  );
}
