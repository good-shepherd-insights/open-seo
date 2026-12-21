import { useMutation } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState, type ReactElement } from "react";
import { cn } from "cn";
import { AskInput } from "@/client/components/chat/SamParts";
import { Button } from "@/client/components/ui/button";
import { samCardQuestions } from "@/client/features/sam/samCardQuestions";
import {
  findingText,
  type SamFindingResult,
} from "@/client/features/sam/samFindings";
import { SamMark } from "@/client/features/sam/SamMark";
import { addSamFindingToActionPlan } from "@/serverFunctions/actionPlan";

/** What a card or page passes in: the rule's result and where Show them goes. */
export type SamFindingProp = {
  result: SamFindingResult | null;
  /** A Link (or button) element for "Show them"; its label comes from the rule. */
  show?: ReactElement;
};

const LINK =
  "h-[34px] gap-1.5 rounded-md px-1 text-sm font-semibold text-foreground hover:bg-transparent hover:underline";

/**
 * SAM's one line on a card or page, worked out free from saved results, with
 * its next steps. "Ask about this" opens questions in place; asking runs the
 * card's own SAM analysis through `onAsk`.
 */
export function SamFinding({
  card,
  finding,
  onAsk,
  page,
}: {
  card: string;
  finding: SamFindingProp;
  onAsk: (question: string) => void;
  /** The larger page version, under a page title. */
  page?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { result, show } = finding;
  if (!result) return null;
  const ask = (question: string) => {
    setAsking(false);
    onAsk(question);
  };
  const askLink = asking ? null : (
    <Button variant="ghost" className={LINK} onClick={() => setAsking(true)}>
      Ask about this
      <ArrowRight aria-hidden className="size-3.5" />
    </Button>
  );
  const questions =
    result.kind === "finding"
      ? result.questions
      : samCardQuestions(card)
          .slice(0, 3)
          .map((question) => question.text);
  const opened = asking ? <AskPanel questions={questions} onAsk={ask} /> : null;

  if (result.kind === "quiet")
    return (
      <div className="rounded-2xl bg-muted px-4 py-3">
        <div className="flex items-center gap-3">
          <SamMark className="size-[22px]" />
          <p className="m-0 flex-1 text-[15px] text-(--body)">{result.text}</p>
          {askLink}
        </div>
        {opened}
      </div>
    );

  return (
    <div
      className={cn(
        "rounded-2xl bg-muted",
        page ? "px-5 py-[18px]" : "px-4 py-3.5",
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
        <SamMark className="size-[22px]" />
        <div className="min-w-0">
          <p
            className={cn(
              "m-0 leading-normal font-medium text-foreground",
              page ? "text-base" : "text-[15px]",
            )}
          >
            {result.parts.map((part, index) =>
              typeof part === "string" ? (
                part
              ) : (
                <strong key={index} className="font-bold">
                  {part.strong}
                </strong>
              ),
            )}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <AddToPlan card={card} text={findingText(result)} />
            {show && result.show ? (
              <Button
                variant="ghost"
                className={LINK}
                nativeButton={show.type === "button"}
                render={show}
              >
                {result.show}
                <ArrowRight aria-hidden className="size-3.5" />
              </Button>
            ) : null}
            {askLink}
          </div>
        </div>
      </div>
      {opened}
    </div>
  );
}

function AddToPlan({ card, text }: { card: string; text: string }) {
  const { projectId } = useParams({ strict: false });
  const add = useMutation({
    mutationFn: () =>
      addSamFindingToActionPlan({
        data: { projectId: projectId!, card, text },
      }),
  });
  if (!projectId) return null;
  return (
    <Button
      variant="outline"
      className="h-[34px] px-3.5 text-sm"
      disabled={add.isPending || add.isSuccess}
      onClick={() => add.mutate()}
    >
      {add.isSuccess
        ? "Added to action plan"
        : add.isError
          ? "Couldn’t add. Try again"
          : "Add to action plan"}
    </Button>
  );
}

function AskPanel({
  questions,
  onAsk,
}: {
  questions: string[];
  onAsk: (question: string) => void;
}) {
  return (
    <div className="mt-3.5 flex flex-col gap-2 border-t border-border pt-3.5">
      <p className="m-0 text-[12.5px] font-semibold text-muted-foreground">
        Ask SAM about this
      </p>
      {questions.map((question) => (
        <button
          key={question}
          type="button"
          className="w-full cursor-pointer rounded-[10px] bg-card px-3 py-2.5 text-left text-sm font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => onAsk(question)}
        >
          {question}
        </button>
      ))}
      <AskInput
        label="Or type your own question"
        onAsk={onAsk}
        className="h-[42px] pr-[5px]"
      />
      <p className="m-0 mt-0.5 text-[12.5px] text-muted-foreground">
        SAM answers here in the card, from this card’s saved results and your
        business profile. Answers use SAM credits.
      </p>
    </div>
  );
}
