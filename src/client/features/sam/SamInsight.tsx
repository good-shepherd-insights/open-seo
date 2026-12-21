/* eslint-disable max-lines -- Analyze with SAM: its button, menu and in-card analysis stay together */
import { useMutation } from "@tanstack/react-query";
import {
  CatchBoundary,
  Link,
  useLocation,
  useParams,
  useRouter,
} from "@tanstack/react-router";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { cn } from "cn";
import { Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { findLastIndex } from "remeda";
import { Suspense, useEffect, useRef, useState } from "react";
import { samCardQuestions } from "@/client/features/sam/samCardQuestions";
import { invalidateSamSessions } from "@/client/features/sam/samQueries";
import { useSamPanel } from "@/client/features/sam/SamPanel";
import { SamMark } from "@/client/features/sam/SamMark";
import { useSamChat } from "@/client/features/sam/useSamChat";
import {
  SAM_CARD_PARAM,
  SAM_QUESTION_PARAM,
  SAM_START_PARAM,
} from "@/client/features/sam/samReturn";
import {
  AnalysisCard,
  ApprovalAsk,
  AskInput,
} from "@/client/components/chat/SamParts";
import { toolStepLabel } from "@/client/components/chat/ChatMessage";
import { ErrorState } from "@/client/components/ErrorState";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { Markdown } from "@/client/components/Markdown";
import { Button } from "@/client/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui/popover";
import { BILLING_ROUTE } from "@/shared/billing";

// Stripe's return is a full page load: one card takes it, once.
let returnTaken = false;

/**
 * "Analyze with SAM" on a card or section: the button, and SAM's analysis,
 * which opens inside that card or section. Nothing outside a project.
 */
export function useAnalyzeWithSam(card: string) {
  const { projectId } = useParams({ strict: false });
  // What SAM was asked about: the section, or something picked in it.
  const [asked, setAsked] = useState<string | null>(null);
  // The question picked or typed in the menu, if any.
  const [question, setQuestion] = useState<string | null>(null);
  // Back from checkout: the question waits for a click, since SAM uses credits.
  const [resume, setResume] = useState<{ question: string | null }>();
  const panel = useSamPanel();
  const open = asked !== null;
  // Without the add-on, asking shows what SAM does instead; buying it there
  // comes back to this card and answers the same question.
  const ask = (subject: string | null, nextQuestion: string | null = null) => {
    if (subject && panel?.hasSam === false)
      return panel.showPitch(card, nextQuestion);
    setQuestion(nextQuestion);
    setAsked(subject);
  };

  // Back from buying SAM (or not) for this card: show it, and after a
  // purchase offer its analysis again; a link never starts a billed run.
  const router = useRouter();
  const returnSearch = useLocation({ select: (l) => l.searchStr });
  useEffect(() => {
    if (!projectId || returnTaken) return;
    const params = new URLSearchParams(returnSearch);
    if (params.get(SAM_CARD_PARAM) !== card) return;
    returnTaken = true;
    const url = new URL(router.history.location.href, window.location.origin);
    // `bought` stays for PurchaseDone, which says SAM is on and clears it.
    for (const key of [SAM_CARD_PARAM, SAM_START_PARAM, SAM_QUESTION_PARAM]) {
      url.searchParams.delete(key);
    }
    router.history.replace(url.pathname + url.search + url.hash);
    if (params.has(SAM_START_PARAM))
      setResume({ question: params.get(SAM_QUESTION_PARAM) });
    requestAnimationFrame(() =>
      document
        .querySelector(`[data-sam-card="${CSS.escape(card)}"]`)
        ?.scrollIntoView({ block: "center" }),
    );
  }, [returnSearch, card, projectId, router]);

  if (!projectId)
    return {
      button: null,
      insight: null,
      ask: (_subject: string, _question?: string) => {},
    };
  const label = (
    <>
      <SamMark className="size-5" />
      Analyze with SAM
    </>
  );
  return {
    // Everyone chooses what SAM looks at first; without the add-on, Ask
    // shows the pitch. Outside the app shell there is only the button.
    button: panel ? (
      <AnalyzeMenu
        card={card}
        label={label}
        onAsk={(text) => ask(card, text)}
      />
    ) : (
      <Button
        variant="ink"
        className={ANALYZE_BUTTON}
        data-sam-card={card}
        aria-expanded={open}
        aria-label={`Analyze ${card} with SAM`}
        onClick={() => ask(open ? null : card)}
      >
        {label}
      </Button>
    ),
    insight:
      resume && !asked ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-muted p-3.5">
          <SamMark className="size-[22px]" />
          <p className="m-0 min-w-0 flex-1 basis-48 text-[14.5px] font-semibold text-foreground">
            {resume.question ?? `Analyze ${card}`}
          </p>
          <Button
            variant="ink"
            className={ANALYZE_BUTTON}
            // Skips the add-on check: just after buying, the billing account
            // can lag Stripe by a few seconds.
            onClick={() => {
              setResume(undefined);
              setQuestion(resume.question);
              setAsked(card);
            }}
          >
            Ask SAM
          </Button>
          <Button variant="ghost" onClick={() => setResume(undefined)}>
            Not now
          </Button>
        </div>
      ) : asked ? (
        <SamInsight
          key={`${asked}\n${question ?? ""}`}
          projectId={projectId}
          card={asked}
          question={question}
          onClose={() => setAsked(null)}
        />
      ) : null,
    /** Opens SAM on `subject`, asking `nextQuestion` when given. */
    ask: (subject: string, nextQuestion?: string) =>
      ask(subject, nextQuestion ?? null),
  };
}

const ANALYZE_BUTTON = "h-9 gap-2 px-3.5 text-sm";

/** The subscriber's Analyze with SAM: common questions, or their own. */
function AnalyzeMenu({
  card,
  label,
  onAsk,
}: {
  card: string;
  label: React.ReactNode;
  onAsk: (question: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pick = (question: string) => {
    setMenuOpen(false);
    onAsk(question);
  };
  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ink"
            className={ANALYZE_BUTTON}
            data-sam-card={card}
            aria-label={`Analyze ${card} with SAM`}
          />
        }
      >
        {label}
        <ChevronDown aria-hidden="true" className="size-3" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="What should SAM look at?"
        className="w-[420px] max-w-[calc(100vw-2rem)] gap-0 rounded-[18px] border border-border p-2.5 ring-0"
      >
        <p className="m-0 flex items-center gap-2.5 px-2.5 pt-2 pb-2.5 text-[15px] font-bold text-foreground">
          <SamMark className="size-[22px]" />
          What should SAM look at?
        </p>
        {samCardQuestions(card).map((item) => (
          <button
            key={item.text}
            type="button"
            className="grid min-h-14 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2 text-left text-foreground outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            onClick={() => pick(item.text)}
          >
            <span>
              <span className="block text-[14.5px] font-semibold">
                {item.text}
              </span>
              <span className="block text-[13px] text-muted-foreground">
                {item.detail}
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-3 text-muted-foreground"
            />
          </button>
        ))}
        <div className="px-0.5 pt-2.5 pb-1">
          <AskInput label="Or type your own question" onAsk={pick} />
        </div>
        <p className="m-0 px-2.5 pt-1 pb-1.5 text-[12.5px] text-muted-foreground">
          SAM reads this card’s latest results and your business profile.
        </p>
      </PopoverContent>
    </Popover>
  );
}

function SamInsight({
  projectId,
  card,
  question,
  onClose,
}: {
  projectId: string;
  card: string;
  question: string | null;
  onClose: () => void;
}) {
  // The page it sits on, from the address: /p/<id>/search-performance → search-performance.
  const location = useLocation();
  const panel = useSamPanel();
  const page = location.pathname.split("/").slice(3).join("/") || "dashboard";
  // What's on screen depends on the page's settings (keyword, audit, tab).
  const settings = location.searchStr
    ? ` Page settings: ${location.searchStr}`
    : "";
  const create = useMutation({
    // Imported on click: every card renders this, and a static import would
    // pull the server function's middleware into each of them (and tests).
    mutationFn: async () => {
      const { createSamSession } = await import("@/serverFunctions/sam");
      return createSamSession({ data: { projectId } });
    },
    onSuccess: () => invalidateSamSessions(projectId),
  });
  // Retrying starts a new chat: a fresh query, and the boundary's reset key.
  const failed = (
    <ErrorState
      variant="inline"
      message="SAM couldn’t start."
      onRetry={() => create.mutate()}
    />
  );
  // Set by the running analysis: hands its messages to the side chat.
  const shareHistory = useRef<(() => void) | null>(null);
  // While SAM works the header offers Stop; before a run exists, Stop closes.
  const [running, setRunning] = useState(true);
  const stopRun = useRef<() => void>(onClose);
  const working = running && !create.isError;
  // A ref: dev mode runs effects twice.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    create.mutate();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- one chat per opening
  }, []);

  return (
    <section
      aria-label={`SAM analysis of ${card}`}
      className="my-1 flex w-full flex-col gap-4 rounded-[18px] bg-muted p-5 text-sm text-foreground"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <SamMark className="size-[26px]" />
          <span className="text-[15px] font-bold">SAM</span>
          <span className="min-w-0 truncate text-[13px] text-muted-foreground">
            on {card}
          </span>
        </div>
        <div className="flex flex-none items-center gap-1">
          {working ? (
            <Button
              variant="outline"
              className="h-9 px-3.5 text-sm"
              onClick={() => stopRun.current()}
            >
              Stop
            </Button>
          ) : (
            <>
              {panel && create.data ? (
                <Button
                  variant="ghost"
                  className="h-9 rounded-full px-2.5 text-sm"
                  onClick={() => {
                    shareHistory.current?.();
                    panel.openSam(create.data.id);
                  }}
                >
                  Continue in chat
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-full text-muted-foreground"
                aria-label="Close SAM analysis"
                title="Close"
                onClick={onClose}
              >
                <X />
              </Button>
            </>
          )}
        </div>
      </div>
      {question ? (
        <div>
          <p className="m-0 text-[12.5px] text-muted-foreground">You asked</p>
          <p className="m-0 text-[15px] font-medium">{question}</p>
        </div>
      ) : null}
      {create.isError ? (
        failed
      ) : create.data ? (
        // A failed chat load stays in this card instead of breaking the page.
        <CatchBoundary
          getResetKey={() => create.data?.id}
          errorComponent={() => failed}
        >
          <Suspense fallback={<Reading card={card} />}>
            <InsightRun
              projectId={projectId}
              sessionId={create.data.id}
              ask={`Analyze the "${card}" section on the ${page} page.${question ? ` The user asks: ${question}` : ""}${settings}`}
              card={card}
              shareHistory={shareHistory}
              stopRun={stopRun}
              onRunning={setRunning}
            />
          </Suspense>
        </CatchBoundary>
      ) : (
        <Reading card={card} />
      )}
    </section>
  );
}

type Step = { label: string; state: "done" | "current" | "pending" };

// Before SAM has called any tool: nothing more is known yet.
const FIRST_STEPS: Step[] = [
  { label: "Deciding what to read", state: "current" },
  { label: "Writing the answer", state: "pending" },
];

/** What SAM is doing, from its real tool calls; the bar is steps done of steps known. */
function Reading({
  card,
  steps = FIRST_STEPS,
}: {
  card: string;
  steps?: Step[];
}) {
  const done = steps.filter((step) => step.state === "done").length;
  return (
    <div role="status" className="flex flex-col gap-4">
      <p className="m-0 text-[19px] leading-[1.4] font-semibold tracking-[-0.015em]">
        Reading your {card.replace(/^your /i, "")}…
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-border">
        <div
          className="h-1 rounded-full bg-primary transition-[width]"
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </div>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {steps.map((step, index) => (
          <li
            key={index}
            className={cn(
              "flex items-center gap-3 text-[14.5px]",
              step.state === "current"
                ? "font-semibold text-foreground"
                : step.state === "done"
                  ? "text-(--body)"
                  : "text-muted-foreground",
            )}
          >
            {step.state === "done" ? (
              <span className="inline-flex size-[22px] flex-none items-center justify-center rounded-full bg-(--pill-done-bg) text-(--pill-done-fg)">
                <Check
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={2.5}
                />
              </span>
            ) : step.state === "current" ? (
              <span className="inline-flex size-[22px] flex-none items-center justify-center rounded-full bg-foreground">
                <span className="size-2 rounded-full bg-primary" />
              </span>
            ) : (
              <span className="size-[22px] flex-none rounded-full border border-dashed border-input" />
            )}
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

// Tools whose own UI already shows (the answer, the go-ahead ask), and
// toolSearch, plumbing the chat hides too.
const UNLISTED_TOOLS = new Set([
  "show_analysis",
  "confirm_credits",
  "toolSearch",
]);

/** The steps of SAM's latest reply: one per tool call, then writing the answer. */
function runSteps(parts: UIMessage["parts"]): Step[] {
  const tools = parts.filter(
    (part) => isToolUIPart(part) && !UNLISTED_TOOLS.has(getToolName(part)),
  );
  const writing = parts.some(
    (part) =>
      part.type === "tool-show_analysis" ||
      (part.type === "text" && part.text.trim()),
  );
  if (!tools.length && !writing) return FIRST_STEPS;
  return [
    ...tools.flatMap((part): Step[] =>
      isToolUIPart(part)
        ? [
            {
              label: toolStepLabel(part),
              state: part.state.startsWith("output") ? "done" : "current",
            },
          ]
        : [],
    ),
    { label: "Writing the answer", state: writing ? "current" : "pending" },
  ];
}

function InsightRun({
  projectId,
  sessionId,
  ask,
  card,
  shareHistory,
  stopRun: stopRef,
  onRunning,
}: {
  projectId: string;
  sessionId: string;
  ask: string;
  card: string;
  shareHistory: { current: (() => void) | null };
  stopRun: { current: () => void };
  onRunning: (running: boolean) => void;
}) {
  const chat = useSamChat(projectId, sessionId);
  const {
    messages,
    sendMessage,
    status,
    error,
    isBusy,
    stopRun,
    addToolApprovalResponse,
  } = chat;

  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void sendMessage({ text: ask });
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- asks once
  }, []);

  // Only SAM's side shows: the analysis, any go-ahead it needs, or its words.
  const parts = messages
    .filter((message) => message.role === "assistant")
    .flatMap((message) => message.parts);
  const shown = parts.filter(
    (part) =>
      part.type === "tool-show_analysis" ||
      ("state" in part && part.state === "approval-requested") ||
      (part.type === "text" && part.text.trim()),
  );
  // The latest reply: everything after the last thing the user sent.
  const latest = messages
    .slice(findLastIndex(messages, (message) => message.role === "user") + 1)
    .flatMap((message) => message.parts);
  // Once the verdict streams in, the answer itself shows the progress.
  const answering = latest.some(
    (part) =>
      part.type === "tool-show_analysis" &&
      "input" in part &&
      typeof part.input === "object" &&
      part.input !== null &&
      "headline" in part.input &&
      typeof part.input.headline === "string",
  );
  const noCredits = error?.message.includes("Payment Required");
  // SAM can end a run without a word (it stops when usage can't be billed).
  const [ran, setRan] = useState(false);
  useEffect(() => {
    if (isBusy) setRan(true);
  }, [isBusy]);
  const endedEmpty = ran && !isBusy && status !== "error" && shown.length === 0;
  // The header's Stop and Continue in chat act on this chat.
  const running = status !== "error" && (!ran || isBusy);
  useEffect(() => {
    shareHistory.current = chat.shareHistory;
    stopRef.current = stopRun;
    onRunning(running);
  });

  return (
    <div aria-live="polite" className="flex flex-col gap-4">
      {shown.map((part, index) =>
        part.type === "tool-show_analysis" ? (
          <AnalysisCard
            key={index}
            part={part}
            live={isBusy}
            onAsk={(text) => void sendMessage({ text })}
            inline
          />
        ) : part.type === "text" ? (
          <Markdown key={index}>{part.text}</Markdown>
        ) : (
          <ApprovalAsk
            key={index}
            part={part}
            onApproval={(id, approved) =>
              void addToolApprovalResponse({ id, approved })
            }
          />
        ),
      )}
      {running && !answering ? (
        <Reading card={card} steps={runSteps(latest)} />
      ) : null}
      {endedEmpty ? (
        <ErrorState
          variant="inline"
          message="SAM stopped before it finished. Check your credits, then try again."
          onRetry={() => void sendMessage({ text: ask })}
        />
      ) : null}
      {status === "error" ? (
        noCredits ? (
          <div role="alert" className="space-y-2">
            <p className="font-medium">You’re out of credits</p>
            <p className="text-muted-foreground">
              Each analysis uses credits. Buy more to keep going.
            </p>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link to={BILLING_ROUTE} />}
            >
              Buy credits
            </Button>
          </div>
        ) : (
          <ErrorState
            variant="inline"
            message={
              getErrorCode(error)
                ? getStandardErrorMessage(error)
                : "SAM couldn’t finish this analysis. Nothing was changed. Try again in a moment."
            }
          />
        )
      ) : null}
    </div>
  );
}
