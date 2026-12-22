import { isToolUIPart, type UIMessage } from "ai";
import { useState, type ReactNode } from "react";
import { cn } from "cn";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Pencil,
  Undo2,
} from "lucide-react";
import {
  AnalysisCard,
  ApprovalAsk,
  toolLabel,
} from "@/client/components/chat/SamParts";
import { CopyButton } from "@/client/components/CopyButton";
import { Markdown } from "@/client/components/Markdown";
import { Button } from "@/client/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/client/components/ui/collapsible";
import { Spinner } from "@/client/components/ui/spinner";
import { Textarea } from "@/client/components/ui/textarea";
import { SamMark } from "@/client/features/sam/SamMark";

// activate_skill is the one tool where the target matters more than the tool
// name: surface which skill the agent loaded instead of a bare "Activate
// skill" badge.
function skillNameFromPart(part: UIMessage["parts"][number]): string | null {
  if (part.type !== "tool-activate_skill" || !("input" in part)) return null;
  const input: unknown = part.input;
  return typeof input === "object" &&
    input !== null &&
    "name" in input &&
    typeof input.name === "string"
    ? input.name
    : null;
}

/** A finished tool call's line: the skill it loaded, else the tool's name. */
export function toolStepLabel(part: UIMessage["parts"][number]) {
  const skillName = skillNameFromPart(part);
  return skillName ? `Skill: ${skillName}` : toolLabel(part.type);
}

// Whether an assistant message already shows something — visible text, reasoning,
// or a tool badge. Used to decide when the standalone typing indicator is still
// needed: a running tool badge already reads as progress, so the dots would
// double up.
export function messageHasVisibleContent(message: UIMessage): boolean {
  return message.parts.some(
    (part) =>
      (part.type === "text" && part.text.trim().length > 0) ||
      (part.type === "reasoning" && part.text.trim().length > 0) ||
      part.type.startsWith("tool-"),
  );
}

// Plain text of a message for the clipboard: its visible text parts only (no
// reasoning traces, no tool payloads).
function messageText(message: UIMessage): string {
  return message.parts
    .filter(
      (part): part is Extract<typeof part, { type: "text" }> =>
        part.type === "text",
    )
    .map((part) => part.text)
    .join("\n")
    .trim();
}

// Hover action bar under a message: copy for every message, undo/edit for user
// messages when the chat wires up the handlers (rewinding needs server support,
// so chats opt in per handler).
function MessageActions({
  message,
  onUndo,
  onStartEdit,
}: {
  message: UIMessage;
  onUndo?: () => void;
  onStartEdit?: () => void;
}) {
  return (
    // -ml-1.5 is the 24px button's padding around its 12px icon, so the
    // first icon sits on the message text's left edge.
    <div className="-ml-1.5 flex gap-0.5 text-muted-foreground reveal-on-hover">
      <CopyButton
        value={messageText(message)}
        successMessage="Message copied"
        label="Copy message"
        variant="ghost"
        size="icon-xs"
      />
      {onStartEdit ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Edit message"
          title="Edit and resend"
          onClick={onStartEdit}
        >
          <Pencil />
        </Button>
      ) : null}
      {onUndo ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Undo from this message"
          title="Undo — remove this message and everything after it"
          onClick={onUndo}
        >
          <Undo2 />
        </Button>
      ) : null}
    </div>
  );
}

// Collapsible "thinking" block for the model's reasoning stream. Collapsed by
// default so the chain-of-thought doesn't bury the answer; while it's still
// streaming it doubles as the progress indicator ("Thinking…" + spinner).
function ReasoningBlock({
  part,
  live,
}: {
  part: Extract<UIMessage["parts"][number], { type: "reasoning" }>;
  live: boolean;
}) {
  // Persisted parts can keep a stale state:"streaming" (interrupted or
  // multi-segment turns), so only trust it while the message is actually
  // being generated — otherwise finished replies show hanging spinners.
  const isStreaming = live && part.state === "streaming";
  return (
    <Collapsible className="text-muted-foreground">
      <CollapsibleTrigger className="group inline-flex items-center gap-1.5 rounded-sm text-xs outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        {isStreaming ? (
          <Spinner className="size-3" />
        ) : (
          <ChevronRight className="size-3 transition-transform group-data-panel-open:rotate-90" />
        )}
        <span>{isStreaming ? "Thinking…" : "Thought process"}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1.5 break-words whitespace-pre-wrap border-l-2 border-border pl-3 text-xs">
        {part.text}
      </CollapsibleContent>
    </Collapsible>
  );
}

type StepState = "done" | "current" | "pending" | "waiting" | "error";

/** One line of SAM's work, in the chat and in a card's tray alike. */
export function StepLine({
  state,
  children,
}: {
  state: StepState;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 text-[14.5px]",
        state === "current"
          ? "font-semibold text-foreground"
          : state === "pending"
            ? "text-muted-foreground"
            : "text-(--body)",
      )}
    >
      <span
        className={cn(
          "inline-flex size-[22px] flex-none items-center justify-center rounded-full",
          state === "current"
            ? "bg-foreground"
            : state === "done"
              ? "bg-(--pill-done-bg) text-(--pill-done-fg)"
              : state === "error"
                ? "bg-destructive/10 text-destructive"
                : "border border-dashed border-input",
        )}
      >
        {state === "current" ? (
          <span className="size-2 animate-pulse rounded-full bg-primary" />
        ) : state === "done" ? (
          <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
        ) : state === "error" ? (
          <AlertTriangle aria-hidden className="size-3.5" />
        ) : null}
      </span>
      {children}
    </div>
  );
}

// One step line for a tool call, in document order inside SAM's turn, so the
// sequence of work stays visible after it completes.
function ToolBadge({
  part,
  live,
  waiting,
}: {
  part: UIMessage["parts"][number];
  live: boolean;
  /** Another call in this step waits for the user's go-ahead, holding this one. */
  waiting: boolean;
}) {
  const skillName = skillNameFromPart(part);
  const runningText = skillName
    ? `Activating ${skillName}`
    : toolLabel(part.type);
  const doneText = toolStepLabel(part);
  const state = "state" in part ? part.state : undefined;
  const isDone = state === "output-available";
  // A "running" part in a message that is no longer being generated never
  // finished — the turn was interrupted. Show it as failed, not spinning.
  const isError = state === "output-error" || (!isDone && !live && !waiting);
  const isRunning = !isError && !isDone && !waiting;
  return (
    <StepLine
      state={
        isRunning ? "current" : isError ? "error" : isDone ? "done" : "waiting"
      }
    >
      {isRunning ? `${runningText}…` : doneText}
    </StepLine>
  );
}

/** SAM's name over its turn, with what it read when the answer says so. */
export function SamByline({ context }: { context?: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <SamMark className="size-[18px]" />
      <span className="font-bold text-foreground">SAM</span>
      {context ? (
        <span className="truncate text-muted-foreground">read {context}</span>
      ) : null}
    </div>
  );
}

// The analysis's own "source" (the card and its saved data), when SAM sent one.
function analysisSource(message: UIMessage): string | undefined {
  for (const part of message.parts) {
    if (part.type !== "tool-show_analysis" || !("input" in part)) continue;
    const input: unknown = part.input;
    if (
      typeof input === "object" &&
      input !== null &&
      "source" in input &&
      typeof input.source === "string"
    )
      return input.source;
  }
  return undefined;
}

/**
 * One chat message. User turns render as "You" over the plain question, with
 * a rule between exchanges; assistant turns render SAM's byline, then each
 * part (reasoning, markdown text, step lines) in document order.
 *
 * Every settled message gets a hover copy button. User messages additionally
 * get undo (rewind the conversation to before this message) and edit (rewind,
 * then resend the edited text) when the chat passes the handlers — both need
 * server support, so chats opt in.
 */
export function ChatMessage({
  message,
  streaming,
  onUndo,
  onEdit,
  onAsk,
  onApproval,
}: {
  message: UIMessage;
  /** True while this message is still being generated: reasoning spinners
   * stay live and the hover actions (copy) are held back until it settles. */
  streaming?: boolean;
  onUndo?: () => void;
  onEdit?: (newText: string) => void;
  /** Send a follow-up or an action from an analysis. */
  onAsk?: (text: string) => void;
  /** Answer a paused tool call. */
  onApproval?: (id: string, approved: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (message.role === "user") {
    if (editing && onEdit) {
      const submit = () => {
        const text = draft.trim();
        setEditing(false);
        if (text && text !== messageText(message)) onEdit(text);
      };
      return (
        <div className="flex flex-col items-start gap-1.5">
          <Textarea
            className="max-h-36"
            value={draft}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
              if (event.key === "Escape") setEditing(false);
            }}
          />
          <div className="flex gap-1.5">
            <Button variant="ghost" size="xs" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="xs" onClick={submit}>
              Save & resend
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className="group flex flex-col gap-1 not-first:border-t not-first:border-border not-first:pt-6">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">You</p>
          <p className="mt-0.5 text-[15px] font-semibold break-words whitespace-pre-wrap text-foreground">
            {messageText(message)}
          </p>
        </div>
        <MessageActions
          message={message}
          onUndo={onUndo}
          onStartEdit={
            onEdit
              ? () => {
                  setDraft(messageText(message));
                  setEditing(true);
                }
              : undefined
          }
        />
      </div>
    );
  }

  const awaitingApproval = message.parts.some(
    (part) => isToolUIPart(part) && part.state === "approval-requested",
  );
  return (
    <div className="group flex flex-col gap-3">
      <SamByline context={analysisSource(message)} />
      <div className="min-w-0 space-y-2.5 text-sm">
        {message.parts.map((part, index) => {
          if (part.type === "reasoning") {
            return part.text.trim() ? (
              <ReasoningBlock
                key={index}
                part={part}
                live={Boolean(streaming)}
              />
            ) : null;
          }
          if (part.type === "text") {
            return part.text.trim() ? (
              <Markdown key={index}>{part.text}</Markdown>
            ) : null;
          }
          // Anthropic's tool search: plumbing, not work the user asked for.
          if (part.type === "tool-toolSearch") return null;
          // SAM's one credit go-ahead for the run: only shown while it asks.
          if (
            part.type === "tool-confirm_credits" &&
            !(isToolUIPart(part) && part.state === "approval-requested")
          )
            return null;
          if (part.type === "tool-show_analysis") {
            return (
              <AnalysisCard
                key={index}
                part={part}
                live={Boolean(streaming)}
                onAsk={onAsk}
              />
            );
          }
          if (isToolUIPart(part) && part.state === "approval-requested") {
            return (
              <ApprovalAsk key={index} part={part} onApproval={onApproval} />
            );
          }
          if (part.type.startsWith("tool-")) {
            return (
              <ToolBadge
                key={index}
                part={part}
                live={Boolean(streaming)}
                waiting={awaitingApproval}
              />
            );
          }
          return null;
        })}
      </div>
      {streaming ? null : <MessageActions message={message} />}
    </div>
  );
}
