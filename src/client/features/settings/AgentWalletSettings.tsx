import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { SectionHeader } from "@/client/components/PageHeader";
import { QueryState } from "@/client/components/QueryState";
import { RowActionsMenu } from "@/client/components/RowActionsMenu";
import { Button } from "@/client/components/ui/button";
import { DropdownMenuItem } from "@/client/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { RenameDialog } from "@/client/features/settings/ApiKeySettings";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { CreateSessionKeyDialog } from "@/client/features/settings/CreateSessionKeyDialog";
import { AddAgentWalletDialog } from "@/client/features/settings/AddAgentWalletDialog";
import { STACK } from "@/client/components/table/stacked";
import { formatUsd } from "@/shared/billing";
import {
  listAgentWallets,
  removeAgentWallet,
  renameAgentWallet,
} from "@/serverFunctions/agentWallets";
import { formatRunDay } from "@/client/lib/db-timestamp";

type AgentWallet = Awaited<ReturnType<typeof listAgentWallets>>[number];

const QUERY_KEY = ["agentWallets"];

export function AgentWalletSettings() {
  const queryClient = useQueryClient();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSessionKeyOpen, setIsSessionKeyOpen] = useState(false);
  const [removing, setRemoving] = useState<AgentWallet | null>(null);
  const [renaming, setRenaming] = useState<AgentWallet | null>(null);
  const projects = useQuery(projectsQueryOptions()).data ?? [];
  const projectName = (projectId: string) =>
    projects.find((project) => project.id === projectId)?.name ?? projectId;

  const walletsQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => listAgentWallets(),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeAgentWallet({ data: { id } }),
    onSuccess: () => {
      toast.success("Agent wallet removed");
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  return (
    <section className="space-y-3">
      <SectionHeader title="Agent wallets" />
      <div className="flex items-start justify-between gap-6">
        <div>
          <p className="text-sm">
            Let an agent sign in with its own wallet instead of a pasted key
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            The agent signs each request, so no key is ever sent. Its calls use
            your plan's credits. A spending cap stops its data lookups, audits
            and rank checks once they reach it; research and SAM bill as usual.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsSessionKeyOpen(true)}
          >
            Create session key
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsAddOpen(true)}
          >
            Add agent wallet
          </Button>
        </div>
      </div>

      <QueryState
        query={walletsQuery}
        errorFallback="We couldn't load your agent wallets."
      >
        {(wallets) =>
          wallets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No agent wallets yet.
            </p>
          ) : (
            <TableCard>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className={STACK.sm.column}>Wallet</TableHead>
                    <TableHead className={STACK.sm.column}>Project</TableHead>
                    <TableHead className={STACK.sm.column}>Spent</TableHead>
                    <TableHead className={STACK.sm.column}>Last used</TableHead>
                    <TableHead className={STACK.sm.column}>Ends</TableHead>
                    <TableHead className={`${STACK.sm.column} w-10`} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {wallets.map((wallet) => {
                    const cells = [
                      [
                        "Wallet",
                        "font-mono whitespace-nowrap",
                        `${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)}`,
                      ],
                      [
                        "Project",
                        "wrap-anywhere sm:max-w-[160px]",
                        wallet.projectId
                          ? projectName(wallet.projectId)
                          : "All projects",
                      ],
                      [
                        "Spent",
                        "whitespace-nowrap",
                        formatUsd(wallet.spentUsd) +
                          (wallet.spendCapUsd == null
                            ? ""
                            : ` of ${formatUsd(wallet.spendCapUsd)}`),
                      ],
                      [
                        "Last used",
                        "",
                        wallet.lastUsedAt
                          ? formatRunDay(wallet.lastUsedAt)
                          : "Never",
                      ],
                      [
                        "Ends",
                        "",
                        wallet.expiresAt
                          ? formatRunDay(wallet.expiresAt)
                          : "Never",
                      ],
                    ] as const;
                    const actions = (
                      <RowActionsMenu label={`Actions for ${wallet.name}`}>
                        <DropdownMenuItem onClick={() => setRenaming(wallet)}>
                          <Pencil />
                          Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setRemoving(wallet)}
                        >
                          <Trash2 />
                          Remove wallet
                        </DropdownMenuItem>
                      </RowActionsMenu>
                    );
                    return (
                      <TableRow key={wallet.id}>
                        <TableCell className="min-w-24 font-medium wrap-anywhere max-sm:pr-4 sm:max-w-[220px]">
                          {/* Phones: the actions sit at the top right of the name, the other columns stack under it. */}
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0">{wallet.name}</span>
                            <div className="shrink-0 sm:hidden">{actions}</div>
                          </div>
                          <dl className={STACK.sm.list}>
                            {cells.map(([label, className, value]) => (
                              <Fragment key={label}>
                                <dt>{label}</dt>
                                <dd className={className}>{value}</dd>
                              </Fragment>
                            ))}
                          </dl>
                        </TableCell>
                        {cells.map(([label, className, value]) => (
                          <TableCell
                            key={label}
                            className={`${STACK.sm.column} text-xs text-muted-foreground ${className}`}
                            title={
                              label === "Wallet" ? wallet.address : undefined
                            }
                          >
                            {value}
                          </TableCell>
                        ))}
                        <TableCell className={STACK.sm.column}>
                          {actions}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableCard>
          )
        }
      </QueryState>

      {removing ? (
        <ConfirmDialog
          title={`Remove “${removing.name}”?`}
          confirmLabel="Remove wallet"
          destructive
          pending={removeMutation.isPending}
          onClose={() => setRemoving(null)}
          onConfirm={() => removeMutation.mutate(removing.id)}
        >
          The agent can't sign in with it anymore.
        </ConfirmDialog>
      ) : null}

      {renaming ? (
        <RenameDialog
          title="Rename agent wallet"
          name={renaming.name}
          onRename={async (name) => {
            await renameAgentWallet({ data: { id: renaming.id, name } });
            toast.success("Agent wallet renamed");
            void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
          }}
          onClose={() => setRenaming(null)}
        />
      ) : null}

      {isSessionKeyOpen ? (
        <CreateSessionKeyDialog
          projects={projects}
          queryKey={QUERY_KEY}
          onClose={() => setIsSessionKeyOpen(false)}
        />
      ) : null}

      {isAddOpen ? (
        <AddAgentWalletDialog
          projects={projects}
          queryKey={QUERY_KEY}
          onClose={() => setIsAddOpen(false)}
        />
      ) : null}
    </section>
  );
}
