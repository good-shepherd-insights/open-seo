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
import { useAddToActionPlan } from "@/client/features/sam/useAddToActionPlan";

/** What a card or page passes in: the rule's result and where Show them goes. */
export type SamFindingProp = {
  result: SamFindingResult | null;
  /** A Link (or button) element for "Show them"; its label comes from the rule. */
  show?: ReactElement;
  /**
   * The matched rows, from data the card already holds, for Show them to
   * list in place: no page to open, so nothing to load or buy.
   */
  list?: (matched: number[]) => { label: string; value: string }[];
};

// 34px on desktop, a 44px tap area on touch.
export const LINK =
  "h-[34px] gap-1.5 pointer-coarse:h-11 rounded-md border-0 px-0 text-sm font-semibold text-foreground hover:bg-transparent hover:underline";

// The tray's links: the board's 4px side padding, pulled back on the left so
// the ink lines up with the text; on touch the 44px tap height overhangs 5px
// each way so the layout keeps the 34px ink box. A link is never filled, open
// (Hide them) or not.
const TRAY_LINK = cn(
  LINK,
  "-ml-1 px-1 pointer-coarse:-my-[5px] aria-expanded:bg-transparent",
);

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
  /** Without a result, the quiet tray still offers Ask about this. */
  finding?: SamFindingProp;
  onAsk: (question: string) => void;
  /** The larger page version, under a page title. */
  page?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [listing, setListing] = useState(false);
  const { result, show, list } = finding ?? {};
  const ask = (question: string) => {
    setAsking(false);
    onAsk(question);
  };
  const askLink = asking ? null : (
    <Button
      variant="ghost"
      className={TRAY_LINK}
      aria-label={`Ask about this: ${card}`}
      onClick={() => setAsking(true)}
    >
      Ask about this
      <Arrow />
    </Button>
  );
  const questions =
    result?.kind === "finding"
      ? result.questions
      : samCardQuestions(card).slice(0, 3);
  const opened = asking ? <AskPanel questions={questions} onAsk={ask} /> : null;

  // No rule for this card: nothing true to say, so the mark leads the ask
  // itself, and opened, the questions, with no empty line beside it.
  if (!result)
    return (
      <div className="rounded-[16px] bg-muted px-4 py-3" data-sam-card={card}>
        {asking ? (
          <AskPanel questions={questions} onAsk={ask} mark />
        ) : (
          // pb-px: Ask's letters sit 1px low in its 34px box, so this evens
          // the painted space above and below them.
          <div className="flex items-center gap-3 pb-px">
            <SamMark className="size-[22px]" />
            {askLink}
          </div>
        )}
      </div>
    );

  // The quiet line: the rule ran on saved data and nothing needs you.
  if (result.kind !== "finding")
    return (
      <div
        className="@container rounded-[16px] bg-muted px-4 py-3"
        data-sam-card={card}
      >
        {/* Mark, then a column like the finding's. Under 30rem the line takes
            the column and Ask about this goes below it; Ask's 34px box holds
            11px of letters, so the space above the line grows to match the
            painted space under Ask. The mark sits in a line of the same text
            and aligns to the line's first baseline. */}
        <div className="flex items-baseline gap-3 @max-[30rem]:pt-[11px] @max-[30rem]:pb-[3px]">
          <span className="shrink-0 text-[15px]">
            <SamMark className="inline-block size-[22px] align-middle" />
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3">
            <p className="m-0 min-w-0 flex-[1_1_16rem] text-[15px] text-(--body) @max-[30rem]:basis-full">
              {result.text}
            </p>
            {askLink}
          </div>
        </div>
        {opened}
      </div>
    );

  return (
    <div
      data-sam-card={card}
      className={cn(
        "@container rounded-[16px] bg-muted",
        page ? "px-5 py-[18px]" : "px-4 py-3.5",
      )}
    >
      {/* Under 30rem the actions stack. Ask's 34px box holds 11px of
          letters, so the space above the text and above the actions grows
          to match the painted space around Ask. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 @max-[30rem]:pt-[7px]">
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
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 @max-[30rem]:mt-[15px] @max-[30rem]:flex-col @max-[30rem]:items-start">
            <AddToPlan card={card} text={findingText(result)} />
            {/* Stacked, the links share a row under the pill; beside, this
                wrapper is not a box. Under 18rem they go one above the other;
                with two links each is then 32.5px tall with no touch overhang,
                so the tap areas meet midway and the painted gaps stay 21.5px. */}
            <div className="contents @max-[30rem]:flex @max-[30rem]:flex-wrap @max-[30rem]:items-center @max-[30rem]:gap-x-3 @max-[30rem]:gap-y-2.5 @max-[18rem]:flex-col @max-[18rem]:items-start @max-[18rem]:gap-0 @max-[18rem]:has-[>:nth-child(2)]:*:my-0! @max-[18rem]:has-[>:nth-child(2)]:*:h-[32.5px]!">
              {list && result.show && result.matched ? (
                <Button
                  variant="ghost"
                  className={TRAY_LINK}
                  aria-expanded={listing}
                  onClick={() => setListing((open) => !open)}
                >
                  {listing ? "Hide them" : result.show}
                  <Arrow className={cn(listing && "rotate-90")} />
                </Button>
              ) : show && result.show ? (
                <Button
                  variant="ghost"
                  className={TRAY_LINK}
                  nativeButton={show.type === "button"}
                  render={show}
                >
                  {result.show}
                  <Arrow />
                </Button>
              ) : null}
              {askLink}
            </div>
          </div>
        </div>
      </div>
      {listing && list && result.matched ? (
        <ul className="m-0 mt-3 list-none divide-y divide-border rounded-[12px] bg-card p-0">
          {list(result.matched).map((row, index) => (
            <li
              key={index}
              // The keyword wraps in full (as in the card tables); a value
              // with no room beside an 8rem keyword goes under it.
              className="flex flex-wrap items-baseline justify-between gap-x-3 px-3.5 py-2 text-sm"
            >
              <span className="min-w-0 flex-[1_1_8rem] font-medium text-foreground [overflow-wrap:anywhere]">
                {row.label}
              </span>
              <span className="shrink-0 text-(--body) tabular-nums">
                {row.value}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {opened}
    </div>
  );
}

/** The board's arrow: a shorter head and heavier stroke than lucide's. */
export function Arrow({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-3.5", className)}
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function AddToPlan({ card, text }: { card: string; text: string }) {
  const { add, projectId } = useAddToActionPlan();
  if (!projectId) return null;
  return (
    <Button
      variant="outline"
      // A 44px tap area on touch, the 34px pill unchanged; a label wider than
      // a narrow tray wraps inside the pill instead of running out of it.
      className="relative h-auto min-h-[34px] max-w-full shrink px-3.5 py-1.5 text-sm whitespace-normal pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[5px]"
      disabled={add.isPending || add.isSuccess}
      onClick={() => add.mutate({ card, text })}
    >
      {add.isSuccess
        ? "Added to action plan"
        : add.isError
          ? "Couldn’t add. Try again"
          : "Add to action plan"}
    </Button>
  );
}

/** Ask about this, opened: the questions, then the user's own. */
export function AskPanel({
  questions,
  onAsk,
  mark,
}: {
  questions: string[];
  onAsk: (question: string) => void;
  /** Leads with SAM's mark, for a tray with no line above to divide from. */
  mark?: boolean;
}) {
  const label = (
    <p className="m-0 text-[12.5px] font-semibold text-muted-foreground">
      Ask SAM about this
    </p>
  );
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        !mark && "mt-3.5 border-t border-border pt-3.5",
      )}
    >
      {mark ? (
        <div className="flex items-center gap-3">
          <SamMark className="size-[22px]" />
          {label}
        </div>
      ) : (
        label
      )}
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
