import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";

/** The action plan's list of findings added from SAM. */
export const actionPlanFindingsKey = (projectId: string) =>
  ["actionPlan", projectId, "findings"] as const;

/** Adds a SAM finding to this project's action plan. */
export function useAddToActionPlan() {
  const { projectId } = useParams({ strict: false });
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: async (finding: { card: string; text: string }) => {
      if (!projectId) throw new Error("Nothing to add.");
      // Imported on click: keeps server middleware out of every card (and test).
      const { addSamFindingToActionPlan } =
        await import("@/serverFunctions/actionPlan");
      // The server caps both; SAM's own wording can run longer.
      return addSamFindingToActionPlan({
        data: {
          projectId,
          card: finding.card.slice(0, 80),
          text: finding.text.slice(0, 500),
        },
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: actionPlanFindingsKey(projectId!),
      }),
  });
  return { add, projectId };
}
