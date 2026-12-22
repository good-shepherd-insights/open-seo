import { useState } from "react";
import { cn } from "cn";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
  AiEngine,
  AiObservationRow,
  AiPrompt,
} from "@/shared/ai-visibility";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { Button } from "@/client/components/ui/button";
import { Spinner } from "@/client/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { STACK } from "@/client/components/table/stacked";
import { PromptActionsMenu } from "./PromptActions";
import { RenameTopicDialog } from "./RenameTopicDialog";
import { StackedResults, WideResultCells } from "./PromptResultCells";
import type { AiTrackerPatch } from "@/types/schemas/ai-visibility";

export enum BrandedFilter {
  All = "all",
  NonBranded = "neutral",
  Branded = "branded",
}

export function PromptInventory({
  projectId,
  prompts,
  topics,
  search,
  brandedFilter,
  engines,
  rows,
  loading,
  scheduled,
  pending,
  onEdit,
  onReduce,
  onReview,
}: {
  projectId: string;
  /** Unarchived prompts; topic pause and archive act on all of them. */
  prompts: AiPrompt[];
  topics: string[];
  search: string;
  brandedFilter: BrandedFilter;
  engines: AiEngine[];
  rows: AiObservationRow[] | undefined;
  /** The run's answers are still loading; prompts show before their rates. */
  loading: boolean;
  /** Whether the tracker has a schedule; pausing only skips scheduled runs. */
  scheduled: boolean;
  pending: boolean;
  onEdit: (prompt: AiPrompt) => void;
  /** Saves with no cost review: pause, archive and topic changes add no answers. */
  onReduce: (patch: AiTrackerPatch) => void;
  onReview: (patch: AiTrackerPatch) => void;
}) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [archiving, setArchiving] = useState<{
    kind: "prompt" | "topic";
    name: string;
    promptIds: string[];
  } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const matches = (prompt: AiPrompt) =>
    (brandedFilter === BrandedFilter.All ||
      prompt.branded === (brandedFilter === BrandedFilter.Branded)) &&
    (!search ||
      prompt.text.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  if (!prompts.some(matches))
    return (
      <p className="p-8 text-center text-sm text-muted-foreground">
        No matching prompts. Add prompts or adjust your search and filter.
      </p>
    );
  return (
    <>
      {/* Phones: results stack under each prompt instead of scrolling sideways; the menu keeps its column. */}
      <Table className="sm:min-w-[900px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-full">Prompts by topic</TableHead>
            <TableHead className={STACK.sm.column}>Engines</TableHead>
            <TableHead className={STACK.sm.column}>Competitors named</TableHead>
            <TableHead className={STACK.sm.column}>Brand mentions</TableHead>
            <TableHead className={STACK.sm.column}>Owned citations</TableHead>
            <TableHead className={STACK.sm.column}>
              <span className="sr-only">Manage tracking</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        {topics.map((topic) => {
          const topicPrompts = prompts.filter(
            (prompt) => prompt.topic === topic,
          );
          const shownPrompts = topicPrompts.filter(matches);
          if (!shownPrompts.length) return null;
          const paused = topicPrompts.every((prompt) => prompt.paused);
          const topicRows = rows?.filter((row) =>
            shownPrompts.some((prompt) => prompt.id === row.promptId),
          );
          const open = !collapsed.includes(topic);
          const topicButton = (
            <Button
              variant="ghost"
              size="sm"
              className="flex h-auto items-center justify-start gap-2 px-0 text-left hover:bg-transparent aria-expanded:bg-transparent max-sm:min-w-0 max-sm:shrink max-sm:whitespace-normal"
              aria-expanded={open}
              onClick={() =>
                setCollapsed((names) =>
                  open
                    ? [...names, topic]
                    : names.filter((name) => name !== topic),
                )
              }
            >
              {open ? <ChevronDown /> : <ChevronRight />}
              <span className="inline-flex items-center gap-2 max-sm:flex-wrap max-sm:gap-y-0">
                {topic}
                <span className="text-xs font-normal text-muted-foreground">
                  {shownPrompts.length}{" "}
                  {shownPrompts.length === 1 ? "prompt" : "prompts"}
                  {paused ? " · Paused" : ""}
                </span>
              </span>
            </Button>
          );
          const topicMenu = (
            <PromptActionsMenu
              label={`Actions for topic ${topic}`}
              kind="topic"
              paused={paused}
              scheduled={scheduled}
              pending={pending}
              onEdit={() => setRenaming(topic)}
              onTogglePause={() => {
                const patch = {
                  prompts: topicPrompts.map((prompt) => ({
                    id: prompt.id,
                    text: prompt.text,
                    paused: !paused,
                  })),
                };
                if (paused) onReview(patch);
                else onReduce(patch);
              }}
              onArchive={() =>
                setArchiving({
                  kind: "topic",
                  name: topic,
                  promptIds: topicPrompts.map((prompt) => prompt.id),
                })
              }
            />
          );
          return (
            <TableBody key={topic}>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                {/* A span over a hidden column adds a phone column, so phones get their own cell. */}
                <TableCell colSpan={2} className="py-3 max-sm:hidden">
                  {topicButton}
                </TableCell>
                {/* Phones: the toggle and its menu share row 1, tops aligned; the results start under the name. */}
                <TableCell className="py-3 pr-4 pl-4 [overflow-wrap:anywhere] sm:hidden">
                  <div className="flex items-start justify-between gap-3">
                    {topicButton}
                    {topicMenu}
                  </div>
                  <div className="pl-6">
                    <StackedResults rows={topicRows} loading={loading} />
                  </div>
                </TableCell>
                <WideResultCells rows={topicRows} loading={loading} />
                <TableCell className={STACK.sm.column}>
                  <div className="flex justify-end">{topicMenu}</div>
                </TableCell>
              </TableRow>
              {open &&
                shownPrompts.map((prompt) => {
                  const promptRows = rows?.filter(
                    (row) => row.promptId === prompt.id,
                  );
                  const ready = promptHasResults(prompt, rows);
                  const running =
                    !ready &&
                    !!promptRows?.some((row) => row.status === "pending");
                  // Without answers there is nothing to inspect yet, so the
                  // prompt and its result cells are grayed out.
                  const dim = ready ? undefined : "opacity-60";
                  const promptMenu = (
                    <PromptActionsMenu
                      label={`Actions for ${prompt.text}`}
                      kind="prompt"
                      paused={prompt.paused}
                      scheduled={scheduled}
                      pending={pending}
                      onEdit={() => onEdit(prompt)}
                      onTogglePause={() => {
                        const patch = {
                          prompts: [
                            {
                              id: prompt.id,
                              text: prompt.text,
                              paused: !prompt.paused,
                            },
                          ],
                        };
                        if (prompt.paused) onReview(patch);
                        else onReduce(patch);
                      }}
                      onArchive={() =>
                        setArchiving({
                          kind: "prompt",
                          name: prompt.text,
                          promptIds: [prompt.id],
                        })
                      }
                    />
                  );
                  return (
                    // Any cell opens the prompt; the link keeps it keyboard reachable.
                    <TableRow
                      key={prompt.id}
                      className={ready ? "cursor-pointer" : undefined}
                      onClick={
                        ready
                          ? () =>
                              void navigate({
                                to: "/p/$projectId/ai-visibility/prompts/$promptId",
                                params: { projectId, promptId: prompt.id },
                              })
                          : undefined
                      }
                    >
                      <TableCell className="py-4 pl-10 first:pl-10 max-sm:pr-4 max-sm:[overflow-wrap:anywhere] sm:min-w-72">
                        {/* Phones: the prompt and its menu share row 1, tops aligned; the rest goes full width below. The menu isn't dimmed, as on desktop. */}
                        <div className="max-sm:flex max-sm:items-start max-sm:justify-between max-sm:gap-3">
                          <div className={cn("max-sm:min-w-0", dim)}>
                            {ready ? (
                              <Link
                                to="/p/$projectId/ai-visibility/prompts/$promptId"
                                params={{ projectId, promptId: prompt.id }}
                                className="whitespace-pre-wrap text-sm font-medium underline-offset-4 hover:underline"
                                data-ph-mask
                                // The row navigates too; this keeps new-tab clicks to one tab.
                                onClick={(event) => event.stopPropagation()}
                              >
                                {prompt.text}
                              </Link>
                            ) : (
                              <span
                                className="whitespace-pre-wrap text-sm font-medium text-muted-foreground"
                                data-ph-mask
                              >
                                {prompt.text}
                              </span>
                            )}
                          </div>
                          <div
                            className="sm:hidden"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {promptMenu}
                          </div>
                        </div>
                        <div className={dim}>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            {running && <Spinner className="size-3" />}
                            {running
                              ? "Collecting answers"
                              : prompt.paused
                                ? "Paused"
                                : "Active"}{" "}
                            · {prompt.branded ? "Branded" : "Non-branded"}
                          </p>
                          <StackedResults
                            engines={engines}
                            rows={promptRows}
                            loading={loading}
                          />
                        </div>
                      </TableCell>
                      <WideResultCells
                        engines={engines}
                        rows={promptRows}
                        loading={loading}
                        className={dim}
                      />
                      <TableCell
                        className={STACK.sm.column}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="flex justify-end">{promptMenu}</div>
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          );
        })}
      </Table>
      {renaming && (
        <RenameTopicDialog
          topic={renaming}
          onClose={() => setRenaming(null)}
          onRename={(name) => {
            // A topic is the name its prompts share, so renaming moves them.
            onReduce({
              prompts: prompts
                .filter((prompt) => prompt.topic === renaming)
                .map((prompt) => ({
                  id: prompt.id,
                  text: prompt.text,
                  topic: name,
                })),
            });
            setRenaming(null);
          }}
        />
      )}
      {archiving && (
        <ConfirmDialog
          title={`Archive ${archiving.kind}?`}
          confirmLabel="Archive"
          destructive
          onConfirm={() => {
            onReduce({ archivePromptIds: archiving.promptIds });
            setArchiving(null);
          }}
          onClose={() => setArchiving(null)}
        >
          {archiving.kind === "topic"
            ? `This stops tracking every prompt in "${archiving.name}".`
            : `This stops tracking "${archiving.name}".`}{" "}
          You can't view archived prompts yet. Their answer history is kept and
          returns if you add the same prompt again.
        </ConfirmDialog>
      )}
    </>
  );
}

/**
 * The tracker state knows earlier runs; answers arriving in the current run
 * unlock a prompt before the state refreshes.
 */
export function promptHasResults(
  prompt: AiPrompt,
  rows: AiObservationRow[] | undefined,
) {
  return (
    prompt.hasResults ||
    !!rows?.some(
      (row) => row.promptId === prompt.id && row.answerStatus === "answered",
    )
  );
}
