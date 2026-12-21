import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Maximize2, X } from "lucide-react";
import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { QueryError } from "@/client/components/QueryState";
import { StatusScreen } from "@/client/components/StatusScreen";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent } from "@/client/components/ui/dialog";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { SamConversation } from "@/client/features/sam/SamConversation";
import { SamMark } from "@/client/features/sam/SamMark";
import { SamPitch } from "@/client/features/sam/SamPitch";
import { useHasSam } from "@/client/features/sam/useHasSam";
import { useSamSessions } from "@/client/features/sam/useSamSessions";

type SamPanelState = {
  hasSam: boolean | undefined;
  /** Opens the chat beside the page, or what SAM does without the add-on. */
  openSam: (sessionId?: string) => void;
  /** Opens the chat without checking the add-on: just after buying it, the
   *  billing account can lag Stripe by a few seconds. */
  openChat: () => void;
  /** What SAM does and costs, for an organization without the add-on.
   *  From a card's Analyze with SAM, buying it returns to that card. */
  showPitch: (card?: string, question?: string | null) => void;
};

const SamPanelContext = createContext<SamPanelState | null>(null);

/** Null outside the app shell (tests, onboarding): callers hide SAM's entry points. */
export function useSamPanel() {
  return useContext(SamPanelContext);
}

/** The chat beside the page, docked on wide screens and full screen on phones. */
export function SamPanelProvider({
  projectId,
  children,
}: {
  projectId: string | null;
  children: (panel: ReactNode) => ReactNode;
}) {
  const hasSam = useHasSam();
  const [chat, setChat] = useState<{ sessionId?: string } | null>(null);
  // The card whose Analyze with SAM opened the pitch, if any.
  const [pitch, setPitch] = useState<{
    card?: string;
    question?: string | null;
  } | null>(null);
  const state: SamPanelState = {
    hasSam,
    openSam: (sessionId) =>
      hasSam === false ? setPitch({}) : setChat({ sessionId }),
    openChat: () => setChat({}),
    showPitch: (card, question) => setPitch({ card, question }),
  };
  // The chat belongs to one project.
  useEffect(() => setChat(null), [projectId]);
  return (
    <SamPanelContext.Provider value={state}>
      {children(
        chat && projectId ? (
          <SamPanel
            projectId={projectId}
            sessionId={chat.sessionId}
            onSession={(sessionId) => setChat({ sessionId })}
            onClose={() => setChat(null)}
          />
        ) : null,
      )}
      <Dialog
        open={pitch !== null}
        onOpenChange={(open) => !open && setPitch(null)}
      >
        <DialogContent
          aria-labelledby="sam-pitch-title"
          showCloseButton={false}
          className="border-0 bg-transparent p-0 shadow-none sm:max-w-[1036px]"
        >
          <SamPitch
            projectId={projectId}
            card={pitch?.card}
            question={pitch?.question}
            onClose={() => setPitch(null)}
          />
        </DialogContent>
      </Dialog>
    </SamPanelContext.Provider>
  );
}

function SamPanel({
  projectId,
  sessionId,
  onSession,
  onClose,
}: {
  projectId: string;
  sessionId: string | undefined;
  onSession: (sessionId: string) => void;
  onClose: () => void;
}) {
  const { sessionsQuery: sessions, createSession: create } = useSamSessions(
    projectId,
    // The panel shows a failed start itself, so no global error toast.
    { onCreated: onSession, onCreateError: () => undefined },
  );
  // The project list is already cached by the header's project menu.
  const domain = useQuery(projectsQueryOptions()).data?.find(
    (project) => project.id === projectId,
  )?.domain;
  // Opens the latest chat, or starts one when the project has none.
  const current = sessionId ?? sessions.data?.[0]?.id;
  const needsChat = !current && sessions.data?.length === 0 && create.isIdle;
  useEffect(() => {
    if (needsChat) create.mutate();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per empty list
  }, [needsChat]);

  return (
    <aside
      aria-label="SAM chat"
      className="fixed inset-0 z-40 flex flex-col bg-card md:static md:z-auto md:w-[460px] md:shrink-0 md:border-l md:border-border"
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-border py-4 pr-3 pl-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <SamMark className="size-7" />
          <div className="min-w-0">
            <p className="text-base leading-tight font-bold text-foreground">
              SAM
            </p>
            {domain ? (
              <p className="truncate text-[12.5px] text-muted-foreground">
                {domain}
              </p>
            ) : null}
          </div>
        </div>
        <Button
          variant="ghost"
          className="h-9 rounded-full px-2.5 text-sm"
          pending={create.isPending}
          onClick={() => create.mutate()}
        >
          New chat
        </Button>
        {current ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-full text-muted-foreground"
            aria-label="Open SAM full page"
            title="Open full page"
            nativeButton={false}
            render={
              <Link
                to="/p/$projectId/sam"
                params={{ projectId }}
                search={{ s: current }}
                onClick={onClose}
              />
            }
          >
            <Maximize2 />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-full text-muted-foreground"
          aria-label="Close SAM"
          title="Close"
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        {sessions.isError && !current ? (
          <StatusScreen>
            <QueryError
              error={sessions.error}
              fallback="Failed to load your chats."
              onRetry={() => void sessions.refetch()}
            />
          </StatusScreen>
        ) : create.isError && !current ? (
          <StatusScreen>
            <QueryError
              error={create.error}
              fallback="Failed to start a new chat."
              onRetry={() => create.mutate()}
            />
          </StatusScreen>
        ) : current ? (
          <Suspense fallback={<StatusScreen pending />}>
            <SamConversation
              key={current}
              projectId={projectId}
              sessionId={current}
            />
          </Suspense>
        ) : (
          <StatusScreen pending />
        )}
      </div>
    </aside>
  );
}

/** Opens SAM beside the page; nothing outside a project or the shell. */
export function AskSamButton({ className }: { className?: string }) {
  const panel = useSamPanel();
  if (!panel) return null;
  return (
    <Button
      variant="ink"
      className={`h-9 gap-2 px-3.5 text-sm ${className ?? ""}`}
      onClick={() => panel.openSam()}
    >
      {/* No tile on the ink button: only the route shows, as on the board. */}
      <SamMark className="size-5 [&_rect]:hidden" />
      Ask SAM
    </Button>
  );
}
