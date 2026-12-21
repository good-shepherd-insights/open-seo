import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { isToolUIPart, type UIMessage } from "ai";
import { cn } from "cn";
import { ArrowUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/client/components/ui/button";

export const toolLabel = (partType: string) => {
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
  // A figure, what it is, and a short note (older answers sent plain lines).
  points: z.array(
    z.union([
      z.string(),
      z.object({
        figure: z.string(),
        lead: z.string(),
        note: z.string().optional(),
      }),
    ]),
  ),
  source: z.string().optional(),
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
  const { projectId } = useParams({ strict: false });
  const queryClient = useQueryClient();
  const parsed = analysisSchema.safeParse("input" in part ? part.input : null);
  const addToPlan = useMutation({
    // Imported on click, as SamInsight does: keeps server middleware out of every card.
    mutationFn: async () => {
      if (!parsed.success || !projectId) throw new Error("Nothing to add.");
      const { addSamFindingToActionPlan } =
        await import("@/serverFunctions/actionPlan");
      // The server caps both; SAM's own wording can run longer.
      return addSamFindingToActionPlan({
        data: {
          projectId,
          card: parsed.data.card.slice(0, 80),
          text: parsed.data.headline.slice(0, 500),
        },
      });
    },
    onSuccess: () => {
      toast.success("Added to your action plan.");
      void queryClient.invalidateQueries({
        queryKey: ["actionPlan", projectId],
      });
    },
    onError: (error) => toast.error(error.message),
  });
  // Still streaming its input: the steps above already show progress.
  if (!parsed.success) return null;
  const { card, headline, points, source, actions, followUps } = parsed.data;
  // A link to the page already open goes nowhere, so SAM does that step instead.
  const here = pathname.split("/")[3] || "dashboard";
  const actionClass = "h-11";
  return (
    <div className="flex flex-col gap-4">
      {inline ? null : <p className="text-muted-foreground">{card}</p>}
      <p className="m-0 max-w-[60ch] text-[19px] leading-[1.4] font-semibold tracking-[-0.015em] text-foreground">
        {headline}
      </p>
      <ul className="m-0 list-none divide-y divide-border rounded-[14px] border border-border bg-card p-0">
        {points.map((point) => {
          const finding =
            typeof point === "string" ? { figure: "", lead: point } : point;
          return (
            <li
              key={`${finding.figure} ${finding.lead}`}
              className="grid grid-cols-[96px_minmax(0,1fr)] gap-3.5 px-[18px] py-3.5"
            >
              <span className="text-xl leading-[1.3] font-bold tracking-[-0.02em] text-foreground tabular-nums">
                {finding.figure}
              </span>
              <span className="min-w-0">
                <span className="block text-[14.5px] leading-[1.4] font-semibold text-foreground">
                  {finding.lead}
                </span>
                {"note" in finding && finding.note ? (
                  <span className="mt-0.5 block text-sm leading-normal text-(--body)">
                    {finding.note}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={actionClass}
          pending={addToPlan.isPending}
          disabled={live || !projectId || addToPlan.isSuccess}
          onClick={() => addToPlan.mutate()}
        >
          {addToPlan.isSuccess ? "Added to action plan" : "Add to action plan"}
        </Button>
        {actions.map((action) =>
          action.page && action.page !== here ? (
            <Button
              key={action.label}
              variant="outline"
              className={actionClass}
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
              {action.label}
            </Button>
          ) : (
            <Button
              key={action.label}
              variant="outline"
              className={actionClass}
              disabled={live || !onAsk}
              onClick={() => onAsk?.(action.label)}
            >
              {action.label}
            </Button>
          ),
        )}
        {inline && onAsk ? (
          <AskInput
            label="Ask a follow-up"
            disabled={live}
            onAsk={onAsk}
            className="min-w-0 flex-[1_1_220px]"
          />
        ) : null}
      </div>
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
      {/* The panel names the source in its own byline above the answer. */}
      {source && inline ? (
        <p className="m-0 text-[12.5px] leading-normal text-muted-foreground">
          Based on {source}.
        </p>
      ) : null}
    </div>
  );
}

/** A one-line question box with a round send button: the menu's and the tray's. */
export function AskInput({
  label,
  onAsk,
  disabled,
  className,
}: {
  label: string;
  onAsk: (text: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className={cn(
        "flex h-11 items-center gap-2 rounded-full border border-input bg-card pr-1.5 pl-3.5 focus-within:ring-3 focus-within:ring-ring/50",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim() || disabled) return;
        onAsk(text.trim());
        setText("");
      }}
    >
      {/* data-slot: 16px on phones (no zoom on focus), 14px from md as the board shows. */}
      <input
        data-slot="input"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base text-foreground md:text-sm outline-none placeholder:text-muted-foreground"
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={disabled}
        className="inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-full bg-foreground text-background disabled:cursor-default disabled:opacity-50"
      >
        <ArrowUp className="size-4" aria-hidden />
      </button>
    </form>
  );
}

/**
 * Tools that change the project but buy nothing: their ask names the change
 * and says no credits are used. Each one's description in the app says "Uses
 * no credits".
 */
const NO_CREDIT_ASKS: Record<string, string> = {
  save_report: "Save this report?",
  save_site_audit_report: "Save this site audit report?",
  build_action_plan: "Update your action plan?",
  delete_report: "Delete this report?",
  set_report_sharing: "Change who can see this report?",
  save_report_template: "Save this report template?",
  make_block_report: "Make this report?",
  delete_report_template: "Delete this report template?",
  update_project_context: "Update your project notes?",
  save_keywords: "Save these keywords?",
  remove_saved_keywords: "Remove these saved keywords?",
  remove_rank_tracking_keywords: "Stop tracking these keywords?",
  pin_rank_tracking_keywords: "Pin these keywords?",
  update_ai_research_keywords: "Update your prompt research keywords?",
  submit_indexnow_urls: "Tell search engines these pages changed?",
  set_search_console_site: "Use this Search Console property?",
  set_google_analytics_property: "Use this Google Analytics property?",
  delete_site_audit: "Delete this site audit?",
  create_project: "Create this project?",
};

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
  usesCredits: z.boolean().optional(),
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
  const noCreditAsk = NO_CREDIT_ASKS[toolName.replace(/^app_/, "")];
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
            {runAsk.success && runAsk.data.usesCredits === false
              ? "No credits used."
              : runAsk.success && runAsk.data.estimate
                ? `This analysis will use credits, roughly ${runAsk.data.estimate}.`
                : "This analysis will use credits."}
          </p>
        </>
      ) : noCreditAsk ? (
        <>
          <p>{noCreditAsk}</p>
          <p className="text-muted-foreground">No credits used.</p>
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
