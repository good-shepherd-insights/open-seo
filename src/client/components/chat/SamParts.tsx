import { Link, useLocation } from "@tanstack/react-router";
import { isToolUIPart, type UIMessage } from "ai";
import { z } from "zod";
import { Button } from "@/client/components/ui/button";

const toolLabel = (partType: string) => {
  const name = partType
    .replace(/^tool-/, "")
    .replace(/^app_/, "")
    .replace(/_/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
};

// The pages an analysis can open (SAM's show_analysis page enum).
const PAGES = {
  dashboard: "/p/$projectId",
  "search-performance": "/p/$projectId/search-performance",
  backlinks: "/p/$projectId/backlinks",
  audit: "/p/$projectId/audit",
  keywords: "/p/$projectId/keywords",
  saved: "/p/$projectId/saved",
  "rank-tracking": "/p/$projectId/rank-tracking",
  "ai-visibility": "/p/$projectId/ai-visibility",
  domain: "/p/$projectId/domain",
  "local-seo": "/p/$projectId/local-seo",
  "brand-lookup": "/p/$projectId/brand-lookup",
  "prompt-explorer": "/p/$projectId/prompt-explorer",
  context: "/p/$projectId/context",
  reports: "/p/$projectId/reports",
} as const;

// SAM's show_analysis input (its schema lives in SAM): the answer for one card.
const analysisSchema = z.object({
  card: z.string(),
  headline: z.string(),
  points: z.array(z.string()),
  actions: z
    .array(
      z.object({
        label: z.string(),
        button: z.string(),
        page: z
          .custom<
            keyof typeof PAGES
          >((value) => typeof value === "string" && Object.hasOwn(PAGES, value))
          .optional(),
      }),
    )
    .default([]),
  followUps: z.array(z.string()).default([]),
});

export function AnalysisCard({
  part,
  live,
  onAsk,
  inline,
}: {
  part: UIMessage["parts"][number];
  live: boolean;
  onAsk?: (text: string) => void;
  /** Shown inside its own card: no card name, and no chat to continue. */
  inline?: boolean;
}) {
  const { pathname } = useLocation();
  const parsed = analysisSchema.safeParse("input" in part ? part.input : null);
  // Still streaming its input: the steps above already show progress.
  if (!parsed.success) return null;
  const { card, headline, points, actions, followUps } = parsed.data;
  // A link to the page already open goes nowhere, so SAM does that step instead.
  const here = pathname.split("/")[3] || "dashboard";
  return (
    <div className="space-y-3">
      {inline ? null : <p className="text-muted-foreground">{card}</p>}
      <p className="text-base font-medium leading-snug">{headline}</p>
      <ul className="list-disc space-y-1 pl-5">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      {actions.map((action) => (
        <div
          key={action.label}
          className="flex items-center justify-between gap-3 border-t border-border pt-3"
        >
          <span className="min-w-0">{action.label}</span>
          {action.page && action.page !== here ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              nativeButton={false}
              render={
                <Link
                  to={PAGES[action.page]}
                  params={(prev: { projectId?: string }) => ({
                    projectId: prev.projectId ?? "",
                  })}
                />
              }
            >
              {action.button}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              disabled={live || !onAsk}
              onClick={() => onAsk?.(action.label)}
            >
              {action.button}
            </Button>
          )}
        </div>
      ))}
      {followUps.length && !live && onAsk && !inline ? (
        <div className="flex flex-wrap gap-2">
          {followUps.map((question) => (
            <Button
              key={question}
              variant="outline"
              size="sm"
              onClick={() => onAsk(question)}
            >
              {question}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// What the go-ahead costs, in the design's words where it names them.
function approvalCost(toolName: string): string {
  if (toolName.includes("site_audit"))
    return "This runs a new audit and uses credits.";
  if (toolName.includes("rank_track")) return "Daily rank checks use credits.";
  return "This may use credits.";
}

// SAM's confirm_credits input (its schema lives in SAM).
const runAskSchema = z.object({
  plan: z.string().optional(),
  estimate: z.string().optional(),
});

export function ApprovalAsk({
  part,
  onApproval,
}: {
  part: UIMessage["parts"][number];
  onApproval?: (id: string, approved: boolean) => void;
}) {
  if (!isToolUIPart(part) || part.state !== "approval-requested") return null;
  const toolName = part.type.replace(/^tool-/, "");
  // SAM's one ask for the run (confirm_credits): its plan and rough cost.
  const runAsk =
    toolName === "confirm_credits" ? runAskSchema.safeParse(part.input) : null;
  return (
    <div className="space-y-2 border-t border-border pt-3">
      {runAsk ? (
        <>
          {runAsk.success && runAsk.data.plan ? (
            <p>{runAsk.data.plan}</p>
          ) : null}
          <p className="text-muted-foreground">
            {runAsk.success && runAsk.data.estimate
              ? `This analysis will use credits, roughly ${runAsk.data.estimate}.`
              : "This analysis will use credits."}
          </p>
        </>
      ) : (
        <>
          <p>{toolLabel(part.type)}</p>
          <p className="text-muted-foreground">{approvalCost(toolName)}</p>
        </>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={!onApproval}
          onClick={() => onApproval?.(part.approval.id, true)}
        >
          Go ahead
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!onApproval}
          onClick={() => onApproval?.(part.approval.id, false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
