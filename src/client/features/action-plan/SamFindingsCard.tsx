import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { cn } from "cn";
import { CardShell } from "@/client/components/CardShell";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { actionPlanFindingsKey } from "@/client/features/sam/useAddToActionPlan";
import {
  getActionPlanFindings,
  removeSamFindingFromActionPlan,
  setSamFindingDone,
} from "@/serverFunctions/actionPlan";

/** SAM findings added to the plan, each with Done and Remove. */
export function SamFindingsCard({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const queryKey = actionPlanFindingsKey(projectId);
  const findings = useQuery({
    queryKey,
    queryFn: () => getActionPlanFindings({ data: { projectId } }),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const setDone = useMutation({
    mutationFn: (input: { id: string; done: boolean }) =>
      setSamFindingDone({ data: { projectId, ...input } }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      removeSamFindingFromActionPlan({ data: { projectId, id } }),
    onSettled: refresh,
  });

  if (!findings.data?.length) return null;
  return (
    <CardShell title="Added from SAM">
      <ul>
        {findings.data.map((finding) => {
          const done = finding.doneAt !== null;
          return (
            <li
              key={finding.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3"
            >
              {/* A finding can hold a long unbroken word, such as an address. */}
              <div className="min-w-0 flex-1 basis-64 wrap-anywhere">
                <p className="text-sm font-medium">{finding.card}</p>
                <p
                  className={cn(
                    "text-sm text-muted-foreground",
                    done && "line-through",
                  )}
                >
                  {finding.text}
                </p>
              </div>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-2 text-[0.9375rem]">
                <Checkbox
                  className="size-5"
                  checked={done}
                  onCheckedChange={(next) =>
                    setDone.mutate({ id: finding.id, done: next })
                  }
                />
                Done
              </label>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove"
                disabled={remove.isPending}
                onClick={() => remove.mutate(finding.id)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
    </CardShell>
  );
}
