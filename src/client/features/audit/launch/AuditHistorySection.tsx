import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import type { UseQueryResult } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { AuditChecksIllustration } from "@/client/components/EmptyIllustrations";
import type { getAuditHistory } from "@/serverFunctions/audit";
import { EmptyState } from "@/client/components/EmptyState";
import { QueryState } from "@/client/components/QueryState";
import { RowActionsMenu } from "@/client/components/RowActionsMenu";
import { DataTableToolbar } from "@/client/components/table/DataTableToolbar";
import { Badge } from "@/client/components/ui/badge";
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
import { formatDate, StatusBadge } from "@/client/features/audit/shared";
import { formatNumber } from "@/client/features/keywords/utils";
import {
  FIXED_LABELS,
  STACK,
  STACKED_FULL,
} from "@/client/components/table/stacked";

type AuditHistory = Awaited<ReturnType<typeof getAuditHistory>>;

export function AuditHistorySection({
  projectId,
  historyQuery,
  onDelete,
}: {
  projectId: string;
  historyQuery: UseQueryResult<AuditHistory>;
  onDelete: (auditId: string) => void;
}) {
  return (
    <QueryState
      query={historyQuery}
      errorFallback="Failed to load audit history"
    >
      {(history) => (
        <AuditHistoryTable
          projectId={projectId}
          history={history}
          onDelete={onDelete}
        />
      )}
    </QueryState>
  );
}

function AuditHistoryTable({
  projectId,
  history,
  onDelete,
}: {
  projectId: string;
  history: AuditHistory;
  onDelete: (auditId: string) => void;
}) {
  if (history.length === 0) {
    return (
      <EmptyState
        illustration={<AuditChecksIllustration />}
        title="Find what's holding your site back"
        description="An audit crawls your pages for broken links, missing titles and pages Google can't index."
      />
    );
  }

  return (
    <TableCard>
      <DataTableToolbar sam="Audit history">
        <h2 className="text-sm font-semibold">Previous Audits</h2>
      </DataTableToolbar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead className={STACK.sm.column}>URL</TableHead>
            <TableHead className={STACK.sm.column}>Status</TableHead>
            <TableHead className={cn(STACK.sm.column, "text-right")}>
              Pages
            </TableHead>
            <TableHead className={STACK.sm.column}>Lighthouse</TableHead>
            <TableHead className={STACK.sm.column} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {history.map((audit) => (
            <TableRow key={audit.id} className="group">
              {/* Phones show only this cell: it ends on the card's content edge. */}
              <TableCell className="text-xs text-muted-foreground max-sm:pr-4 sm:whitespace-nowrap">
                {/* Phones: the actions sit on the date's row, the date centred on View. */}
                <div className="flex items-center justify-between gap-3">
                  {formatDate(audit.startedAt)}
                  <div className="flex shrink-0 items-center text-foreground sm:hidden">
                    <HistoryActions
                      projectId={projectId}
                      auditId={audit.id}
                      onDelete={onDelete}
                    />
                  </div>
                </div>
                {/* Phones: the audit's details stack under its date instead of scrolling sideways. */}
                {/* mt-2: 8px between View and the first detail. */}
                <dl className={cn(STACK.sm.list, FIXED_LABELS, "mt-2")}>
                  <dt>URL</dt>
                  <dd className={`${STACKED_FULL} text-foreground`}>
                    {audit.startUrl}
                  </dd>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge status={audit.status} />
                  </dd>
                  <dt>Pages</dt>
                  <dd className="tabular-nums">
                    {formatNumber(audit.pagesTotal || audit.pagesCrawled)}
                  </dd>
                  {audit.ranLighthouse ? (
                    <>
                      <dt>Lighthouse</dt>
                      <dd>
                        <Badge variant="outline" size="sm">
                          Yes
                        </Badge>
                      </dd>
                    </>
                  ) : null}
                </dl>
              </TableCell>
              {/* Customer data: the URL wraps in full, never cut off. */}
              <TableCell
                className={cn(STACK.sm.column, "[overflow-wrap:anywhere]")}
              >
                {audit.startUrl}
              </TableCell>
              <TableCell className={STACK.sm.column}>
                <StatusBadge status={audit.status} />
              </TableCell>
              <TableCell
                className={cn(STACK.sm.column, "text-right tabular-nums")}
              >
                {formatNumber(audit.pagesTotal || audit.pagesCrawled)}
              </TableCell>
              <TableCell className={STACK.sm.column}>
                {audit.ranLighthouse ? (
                  <Badge variant="outline" size="sm">
                    Yes
                  </Badge>
                ) : null}
              </TableCell>
              <TableCell className={STACK.sm.column}>
                <HistoryActions
                  projectId={projectId}
                  auditId={audit.id}
                  onDelete={onDelete}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}

function HistoryActions({
  projectId,
  auditId,
  onDelete,
}: {
  projectId: string;
  auditId: string;
  onDelete: (auditId: string) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-2 reveal-on-hover">
      <Button
        size="xs"
        nativeButton={false}
        render={
          <Link
            to="/p/$projectId/audit"
            params={{ projectId }}
            search={{ auditId, tab: "overview" }}
          />
        }
      >
        View
      </Button>
      <RowActionsMenu label="Audit actions">
        <DropdownMenuItem
          variant="destructive"
          onClick={() => onDelete(auditId)}
        >
          <Trash2 />
          Delete audit
        </DropdownMenuItem>
      </RowActionsMenu>
    </div>
  );
}
