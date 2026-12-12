import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AgentStrip } from "@/client/features/agents/AgentStrip";
import { captureClientEvent } from "@/client/lib/posthog";
import { dismissDashboardAgentCard } from "@/serverFunctions/dashboard";

// For people with no agent of their own, or one that needs attention: the
// shared strip that sends them to Agent setup, dismissable per project.
export function DashboardAgentStrip({ projectId }: { projectId: string }) {
  const dismiss = useDismissAgentCard(projectId);
  return (
    <AgentStrip
      hideWhenConnected
      onDismiss={dismiss.isPending ? undefined : () => dismiss.mutate()}
    />
  );
}

function useDismissAgentCard(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => dismissDashboardAgentCard({ data: { projectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["dashboardActivation", projectId],
      });
      captureClientEvent("dashboard:agent_card_dismiss");
    },
  });
}
