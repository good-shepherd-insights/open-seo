import { useMutation } from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useParams,
  useRouter,
} from "@tanstack/react-router";
import { X } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { invalidateSamSessions } from "@/client/features/sam/samQueries";
import { useSamPanel } from "@/client/features/sam/SamPanel";
import { useSamChat } from "@/client/features/sam/useSamChat";
import {
  SAM_CARD_PARAM,
  SAM_START_PARAM,
} from "@/client/features/sam/samReturn";
import { AnalysisCard, ApprovalAsk } from "@/client/components/chat/SamParts";
import { ErrorState } from "@/client/components/ErrorState";
import { Markdown } from "@/client/components/Markdown";
import { Button } from "@/client/components/ui/button";
import { Spinner } from "@/client/components/ui/spinner";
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
  const panel = useSamPanel();
  const open = asked !== null;
  // Without the add-on, Analyze with SAM shows what SAM does instead; buying
  // it there comes back to this card.
  const ask = (subject: string | null) =>
    subject && panel?.hasSam === false
      ? panel.showPitch(card)
      : setAsked(subject);

  // Back from buying SAM (or not) for this card: show it, and after a
  // purchase start its analysis. Skips the add-on check: just after buying,
  // the billing account can lag Stripe by a few seconds.
  const router = useRouter();
  const returnSearch = useLocation({ select: (l) => l.searchStr });
  useEffect(() => {
    if (!projectId || returnTaken) return;
    const params = new URLSearchParams(returnSearch);
    if (params.get(SAM_CARD_PARAM) !== card) return;
    returnTaken = true;
    const url = new URL(router.history.location.href, window.location.origin);
    // `bought` stays for PurchaseDone, which says SAM is on and clears it.
    for (const key of [SAM_CARD_PARAM, SAM_START_PARAM]) {
      url.searchParams.delete(key);
    }
    router.history.replace(url.pathname + url.search + url.hash);
    if (params.has(SAM_START_PARAM)) setAsked(card);
    requestAnimationFrame(() =>
      document
        .querySelector(`[data-sam-card="${CSS.escape(card)}"]`)
        ?.scrollIntoView({ block: "center" }),
    );
  }, [returnSearch, card, projectId, router]);

  if (!projectId) return { button: null, insight: null, ask: () => {} };
  return {
    button: (
      <Button
        variant="link"
        size="sm"
        className="px-0"
        data-sam-card={card}
        aria-expanded={open}
        aria-label={`Analyze ${card} with SAM`}
        onClick={() => ask(open ? null : card)}
      >
        Analyze with SAM
      </Button>
    ),
    insight: asked ? (
      <SamInsight
        key={asked}
        projectId={projectId}
        card={asked}
        onClose={() => setAsked(null)}
      />
    ) : null,
    ask: (subject: string) => ask(subject),
  };
}

function SamInsight({
  projectId,
  card,
  onClose,
}: {
  projectId: string;
  card: string;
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
  // Set by the running analysis: hands its messages to the side chat.
  const shareHistory = useRef<(() => void) | null>(null);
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
      className="w-full space-y-3 rounded-lg border border-primary/40 bg-background p-4 text-sm"
    >
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold tracking-wide text-primary">
          SAM
        </span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {card}
        </span>
        {panel && create.data ? (
          <Button
            variant="link"
            size="sm"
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
          size="icon-sm"
          aria-label="Close SAM analysis"
          title="Close"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      {create.isError ? (
        <ErrorState
          variant="inline"
          message="SAM couldn’t start."
          onRetry={() => create.mutate()}
        />
      ) : create.data ? (
        <Suspense fallback={<Reading card={card} />}>
          <InsightRun
            projectId={projectId}
            sessionId={create.data.id}
            ask={`Analyze the "${card}" section on the ${page} page.${settings}`}
            card={card}
            shareHistory={shareHistory}
          />
        </Suspense>
      ) : (
        <Reading card={card} />
      )}
    </section>
  );
}

function Reading({ card, onStop }: { card: string; onStop?: () => void }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 text-muted-foreground"
    >
      <Spinner /> Reading {card}…
      {onStop ? (
        <Button variant="outline" size="sm" onClick={onStop}>
          Stop
        </Button>
      ) : null}
    </div>
  );
}

function InsightRun({
  projectId,
  sessionId,
  ask,
  card,
  shareHistory,
}: {
  projectId: string;
  sessionId: string;
  ask: string;
  card: string;
  shareHistory: { current: (() => void) | null };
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
  // Continue in chat opens this chat in the side panel; it starts from this.
  useEffect(() => {
    shareHistory.current = chat.shareHistory;
  });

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
  const noCredits = error?.message.includes("Payment Required");
  // SAM can end a run without a word (it stops when usage can't be billed).
  const [ran, setRan] = useState(false);
  useEffect(() => {
    if (isBusy) setRan(true);
  }, [isBusy]);
  const endedEmpty = ran && !isBusy && status !== "error" && shown.length === 0;

  return (
    <div aria-live="polite" className="space-y-3">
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
      {isBusy ? <Reading card={card} onStop={stopRun} /> : null}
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
            message="SAM couldn’t finish this analysis. Nothing was changed. Try again in a moment."
          />
        )
      ) : null}
    </div>
  );
}
