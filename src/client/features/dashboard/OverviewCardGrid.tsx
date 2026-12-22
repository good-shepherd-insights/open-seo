import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DragDropProvider,
  KeyboardSensor,
  PointerSensor,
} from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { toast } from "sonner";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GripVertical } from "lucide-react";
import {
  getOverviewCardOrder,
  saveOverviewCardOrder,
} from "@/serverFunctions/dashboard";
import {
  overviewCardIdSchema,
  type OverviewCardId,
} from "@/types/schemas/dashboard";
import {
  mergeOverviewCardOrder,
  orderOverviewCards,
} from "./overviewCardOrder";

export type OverviewCard = {
  key: OverviewCardId;
  node: ReactNode;
};

const CARD_NAMES: Record<OverviewCardId, string> = {
  keywordResearch: "Keyword research",
  domainOverview: "Domain overview",
  competitors: "Competitors",
  rankTracking: "Rank tracking",
  localSeo: "Local SEO",
  backlinks: "Backlinks",
  audit: "Site health",
  gsc: "GSC",
  ga4: "Google Analytics",
  newQueries: "New keywords",
  savedKeywords: "Saved keywords",
};

// The whole card still drags; the handle shows that it can.
const sensors = [
  PointerSensor.configure({ activatorElements: (source) => [source.element] }),
  KeyboardSensor,
];

const ARROW_STEPS: Record<string, number | undefined> = {
  ArrowUp: -1,
  ArrowLeft: -1,
  ArrowDown: 1,
  ArrowRight: 1,
};

function SortableCard({
  card,
  index,
  disabled,
  onMove,
}: {
  card: OverviewCard;
  index: number;
  disabled: boolean;
  onMove: (step: number) => boolean;
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id: card.key,
    index,
    disabled,
  });
  const button = useRef<HTMLButtonElement | null>(null);
  const refocus = useRef(false);
  // Moving the card in the page drops focus from the handle that moved it.
  useEffect(() => {
    if (refocus.current) button.current?.focus();
    refocus.current = false;
  }, [index]);
  return (
    <div ref={ref} className="relative min-w-0">
      {card.node}
      <button
        ref={(element) => {
          button.current = element;
          handleRef(element);
        }}
        type="button"
        aria-label={`Move ${CARD_NAMES[card.key]}`}
        title="Drag the card, or use the arrow keys"
        // In the card's left padding, level with the title row, so the title
        // keeps the content's left edge. 19px = card border 1 + padding 28 +
        // half the 24px title line - half this 44px handle.
        className="absolute top-[19px] left-0 flex h-11 w-7 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
        onKeyDown={(event) => {
          const step = ARROW_STEPS[event.key];
          if (!step || isDragging) return;
          event.preventDefault();
          refocus.current = onMove(step);
        }}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function OverviewCardGrid({
  projectId,
  cards,
}: {
  projectId: string;
  cards: OverviewCard[];
}) {
  const [moved, setMoved] = useState("");
  const queryClient = useQueryClient();
  const queryKey = ["overviewCardOrder", projectId] as const;
  const orderQuery = useQuery({
    queryKey,
    queryFn: () => getOverviewCardOrder({ data: { projectId } }),
  });
  const save = useMutation({
    mutationFn: (order: OverviewCardId[]) =>
      saveOverviewCardOrder({ data: { projectId, order } }),
    onMutate: async (order) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<OverviewCardId[] | null>(
        queryKey,
      );
      queryClient.setQueryData(queryKey, order);
      return { previous };
    },
    onError: (_error, _order, context) => {
      queryClient.setQueryData(queryKey, context?.previous ?? null);
      toast.error("Could not save your card order. Please try again.");
    },
    onSuccess: ({ order }) => queryClient.setQueryData(queryKey, order),
  });

  const ordered = orderOverviewCards(cards, orderQuery.data ?? null);
  const visibleIds = ordered.map((card) => card.key);
  // A saved order from before a card existed lacks it: the save needs every id.
  const base = [...(orderQuery.data ?? []), ...visibleIds];
  const completeOrder = [
    ...new Set([...base, ...overviewCardIdSchema.options]),
  ];

  // One tree while the saved order loads and after: swapping trees remounted
  // every card, closing whatever was open in it (such as SAM's tray).
  const locked = orderQuery.isPending || orderQuery.isError || save.isPending;

  const moveCard = (from: number, to: number) => {
    const next = [...visibleIds];
    next.splice(to, 0, ...next.splice(from, 1));
    save.mutate(mergeOverviewCardOrder(completeOrder, next));
  };

  return (
    <DragDropProvider
      sensors={sensors}
      onDragEnd={(event) => {
        if (event.canceled || locked) return;
        const { source } = event.operation;
        if (!isSortable(source) || source.initialIndex === source.index) return;
        moveCard(source.initialIndex, source.index);
      }}
    >
      <div
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
        aria-busy={orderQuery.isPending}
      >
        {ordered.map((card, index) => (
          <SortableCard
            key={card.key}
            card={card}
            index={index}
            disabled={locked}
            onMove={(step) => {
              const to = index + step;
              if (locked || !ordered[to]) return false;
              moveCard(index, to);
              setMoved(
                `${CARD_NAMES[card.key]} moved to position ${to + 1} of ${ordered.length}.`,
              );
              return true;
            }}
          />
        ))}
      </div>
      <p role="status" className="sr-only">
        {moved}
      </p>
    </DragDropProvider>
  );
}
