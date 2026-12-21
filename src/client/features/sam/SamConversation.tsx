import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { CatchBoundary, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { findLast } from "remeda";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { ChatComposer } from "@/client/features/sam/ChatComposer";
import { useSamChat } from "@/client/features/sam/useSamChat";
import { captureClientEvent } from "@/client/lib/posthog";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { BILLING_ROUTE } from "@/shared/billing";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { ErrorState } from "@/client/components/ErrorState";
import { StatusScreen } from "@/client/components/StatusScreen";
import { Button } from "@/client/components/ui/button";
import {
  ChatMessage,
  messageHasVisibleContent,
  SamByline,
} from "@/client/components/chat/ChatMessage";
import { useStickToBottom } from "@/client/components/chat/useStickToBottom";

const SUGGESTIONS = [
  "What keywords should I focus on next?",
  "Who are my top SERP competitors?",
  "How is my Search Console traffic trending?",
  "Find quick-win keywords I already rank for",
];

type ConversationProps = { projectId: string; sessionId: string };

/** The chat; a failed history load stays inside it instead of breaking the page. */
export function SamConversation(props: ConversationProps) {
  const queryError = useQueryErrorResetBoundary();
  return (
    <CatchBoundary
      getResetKey={() => props.sessionId}
      errorComponent={({ reset }) => (
        <StatusScreen>
          <ErrorState
            variant="inline"
            message="Couldn’t load this chat."
            onRetry={() => {
              // Lets the failed history query fetch again on remount.
              queryError.reset();
              reset();
            }}
          />
        </StatusScreen>
      )}
    >
      <Conversation {...props} />
    </CatchBoundary>
  );
}

function Conversation({ projectId, sessionId }: ConversationProps) {
  const {
    messages,
    sendMessage,
    status,
    error,
    isBusy,
    stopRun,
    rewindTo,
    addToolApprovalResponse,
  } = useSamChat(projectId, sessionId);
  const { scrollRef, onScroll, pinToBottom } = useStickToBottom(
    messages,
    status,
  );
  const sendText = (
    text: string,
    source: "composer" | "suggestion" | "edit" | "retry" = "composer",
  ) => {
    pinToBottom();
    captureClientEvent("sam:message_send", {
      session_id: sessionId,
      project_id: projectId,
      source,
      chars: text.length,
    });
    void sendMessage({ text });
  };

  useEffect(() => {
    if (status !== "error") return;
    captureClientEvent("sam:client_error", {
      session_id: sessionId,
      project_id: projectId,
      kind: "turn",
    });
  }, [status, sessionId, projectId]);

  const undoFrom = (messageId: string) => void rewindTo(messageId);
  const editAndResend = async (
    messageId: string,
    newText: string,
    source: "edit" | "retry" = "edit",
  ) => {
    if (await rewindTo(messageId)) sendText(newText, source);
  };
  const lastUserMessage = findLast(messages, (m) => m.role === "user");
  const retryLast = () => {
    if (!lastUserMessage) return;
    const text = lastUserMessage.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n");
    void editAndResend(lastUserMessage.id, text, "retry");
  };

  const lastMessage = messages[messages.length - 1];
  const showTyping =
    isBusy &&
    (lastMessage?.role !== "assistant" ||
      !messageHasVisibleContent(lastMessage));
  const showSuggestions = messages.length === 0 && !isBusy;

  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto p-5"
      >
        <div className="mx-auto max-w-2xl space-y-6">
          {messages.length === 0 ? (
            <div className="space-y-2 text-sm text-(--body)">
              <SamByline />
              <p>
                Hey, I’m SAM — your in-app SEO agent. I can research keywords,
                size up competitors, read your SERPs, backlinks, rank tracking
                and Search Console, and turn it into next steps for this
                project.
              </p>
              <p>Ask me anything, or start with one of these:</p>
            </div>
          ) : null}

          {messages.map((message, index) => (
            <ChatMessage
              key={message.id}
              message={message}
              streaming={
                isBusy &&
                index === messages.length - 1 &&
                message.role === "assistant"
              }
              onUndo={
                // Allowed even mid-turn: rewind stops the reply first, so undo
                // doubles as "stop and take it back".
                message.role === "user" ? () => undoFrom(message.id) : undefined
              }
              onEdit={
                message.role === "user"
                  ? (newText) => void editAndResend(message.id, newText)
                  : undefined
              }
              onAsk={(text) => sendText(text, "suggestion")}
              onApproval={(id, approved) =>
                void addToolApprovalResponse({ id, approved })
              }
            />
          ))}

          {showTyping ? (
            <div
              role="status"
              aria-label="SAM is working"
              className="flex flex-col gap-3"
            >
              {/* An empty reply already shows SAM's byline. */}
              {lastMessage?.role === "assistant" ? null : <SamByline />}
              <span className="flex size-[22px] items-center justify-center rounded-full bg-foreground">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
              </span>
            </div>
          ) : null}

          {status === "error" ? (
            <ErrorState
              variant="inline"
              message={
                error?.message.includes("Payment Required")
                  ? "You're out of SAM credits."
                  : getErrorCode(error)
                    ? getStandardErrorMessage(error)
                    : "SAM stopped before finishing this reply."
              }
              onRetry={lastUserMessage ? retryLast : undefined}
              isRetrying={isBusy}
            />
          ) : null}

          {showSuggestions ? (
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((question) => (
                <Button
                  key={question}
                  variant="outline"
                  size="sm"
                  className="rounded-full text-xs text-muted-foreground"
                  onClick={() => sendText(question, "suggestion")}
                >
                  {question}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex-shrink-0 border-t border-border px-5 pt-4 pb-[18px]">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5">
          <ChatComposer busy={isBusy} onSend={sendText} onStop={stopRun} />
          {isHostedClientAuthMode() ? <CreditsLeft /> : null}
        </div>
      </div>
    </div>
  );
}

/** The shared credit balance SAM spends from; hidden until it loads. */
function CreditsLeft() {
  const { accountQuery, totalRemaining } = useCreditBalance();
  if (!accountQuery.data) return null;
  // Formatted as the header's NavBalance does.
  const balance = `$${Math.max(0, totalRemaining).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  return (
    <p className="text-[12.5px] text-muted-foreground tabular-nums">
      {balance} credits left ·{" "}
      <Link
        to={BILLING_ROUTE}
        className="underline underline-offset-2 hover:text-foreground"
      >
        Billing
      </Link>
    </p>
  );
}
