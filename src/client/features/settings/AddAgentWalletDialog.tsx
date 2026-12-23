import { useMutation, useQueryClient } from "@tanstack/react-query";
import { revalidateLogic } from "@tanstack/react-form";
import { toast } from "sonner";
import { z } from "zod";
import { CopyButton } from "@/client/components/CopyButton";
import { FormDialog } from "@/client/components/FormDialog";
import { useAppForm } from "@/client/components/form/useAppForm";
import { Button } from "@/client/components/ui/button";
import {
  localDate,
  MAX_KEY_NAME_LENGTH,
  nameSchema,
} from "@/client/features/settings/CreateApiKeyDialog";
import { useSession } from "@/lib/auth-client";
import {
  agentWalletApprovalMessage,
  spendCapField,
} from "@/shared/agent-wallets";
import { createAgentWallet } from "@/serverFunctions/agentWallets";

const ALL_PROJECTS = "all";

const addWalletSchema = z.object({
  name: nameSchema,
  address: z
    .string()
    .trim()
    .regex(/^0x[0-9a-fA-F]{40}$/, "Enter the agent's 0x wallet address"),
  projectId: z.string(),
  expires: z
    .string()
    .refine(
      (value) =>
        value === "" || (value >= localDate(1) && value <= localDate(364)),
      "Pick a date within the next year",
    ),
  signature: z
    .string()
    .trim()
    .regex(/^0x[0-9a-fA-F]+$/, "Paste the 0x signature the agent returned"),
  spendCap: spendCapField,
});

export function AddAgentWalletDialog({
  projects,
  queryKey,
  onClose,
}: {
  projects: { id: string; name: string }[];
  queryKey: string[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const userId = useSession().data?.user.id ?? "";
  const message = agentWalletApprovalMessage(userId);
  const addMutation = useMutation({
    mutationFn: (value: z.infer<typeof addWalletSchema>) =>
      createAgentWallet({
        data: {
          name: value.name.trim(),
          address: value.address.trim(),
          projectId: value.projectId === ALL_PROJECTS ? null : value.projectId,
          expiresAt: value.expires
            ? new Date(`${value.expires}T23:59:59`).toISOString()
            : null,
          spendCapUsd: value.spendCap ? Number(value.spendCap) : null,
          signature: value.signature.trim(),
        },
      }),
    onSuccess: () => {
      toast.success("Agent wallet added");
      void queryClient.invalidateQueries({ queryKey });
      onClose();
    },
  });
  const form = useAppForm({
    defaultValues: {
      name: "",
      address: "",
      projectId: ALL_PROJECTS,
      expires: "",
      spendCap: "",
      signature: "",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: addWalletSchema },
    onSubmit: async ({ value }) => {
      await addMutation.mutateAsync(value);
    },
  });

  return (
    <FormDialog
      title="Add agent wallet"
      onClose={onClose}
      actions={
        <>
          <Button
            variant="outline"
            disabled={addMutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-agent-wallet"
            pending={addMutation.isPending}
          >
            Add
          </Button>
        </>
      }
    >
      <form.AppForm>
        <form.Form id="add-agent-wallet" className="grid gap-4">
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                label="Name"
                placeholder="Hermes on the build server"
                maxLength={MAX_KEY_NAME_LENGTH}
                required
                autoFocus
              />
            )}
          </form.AppField>
          <form.AppField name="address">
            {(field) => (
              <field.TextField
                label="Wallet address"
                description="The address the agent signs with."
                placeholder="0x…"
                required
              />
            )}
          </form.AppField>
          <div className="grid gap-1.5">
            <p className="text-sm">
              Ask the agent to sign this message with that wallet
            </p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto rounded bg-muted px-2.5 py-2 font-mono text-xs">
                {message}
              </code>
              <CopyButton
                value={message}
                successMessage="Message copied"
                label="Copy message"
                variant="ghost"
                size="icon-sm"
              />
            </div>
          </div>
          <form.AppField name="signature">
            {(field) => (
              <field.TextField
                label="Signature"
                description="Proves the wallet is the agent's, so nobody can add a wallet they don't control."
                placeholder="0x…"
                required
              />
            )}
          </form.AppField>
          <form.AppField name="projectId">
            {(field) => (
              <field.SelectField
                label="Project"
                description="An agent for one project can't open the others."
                items={[
                  { value: ALL_PROJECTS, label: "All projects" },
                  ...projects.map((project) => ({
                    value: project.id,
                    label: project.name,
                  })),
                ]}
              />
            )}
          </form.AppField>
          <form.AppField name="spendCap">
            {(field) => (
              <field.TextField
                label="Spending cap (USD)"
                description="Leave empty for no cap."
                inputMode="decimal"
              />
            )}
          </form.AppField>
          <form.AppField name="expires">
            {(field) => (
              <field.TextField
                label="Ends"
                description="Leave empty to keep it until you remove it."
                type="date"
                min={localDate(1)}
                max={localDate(364)}
              />
            )}
          </form.AppField>
        </form.Form>
      </form.AppForm>
    </FormDialog>
  );
}
