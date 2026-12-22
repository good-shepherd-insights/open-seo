import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { cn } from "cn";
import { ReportIllustration } from "@/client/components/EmptyIllustrations";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { RowActionsMenu } from "@/client/components/RowActionsMenu";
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
import { formatCreatedBy } from "@/client/features/reports/shared";
import { reportTypeName } from "@/client/features/reports/reportTypes";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { STACK } from "@/client/components/table/stacked";
import type { ReportListItem } from "@/serverFunctions/reports";
import { REPORT_APP_LIST_LIMIT } from "@/types/schemas/reports";

export function ReportsList({
  projectId,
  reports,
  onDelete,
}: {
  projectId: string;
  reports: ReportListItem[];
  onDelete: (report: ReportListItem) => void;
}) {
  if (reports.length === 0) {
    return (
      <EmptyState
        illustration={<ReportIllustration />}
        title="No reports yet"
        description="Ask your AI agent for an SEO audit or a competitor analysis and its report is saved here."
        action={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/ai" />}
          >
            Set up your agent
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead className={STACK.sm.column}>Created by</TableHead>
              <TableHead className={STACK.sm.column}>Type</TableHead>
              <TableHead className={STACK.sm.column}>Updated</TableHead>
              <TableHead className={STACK.sm.column} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((report) => {
              const menu = (
                <RowActionsMenu label={`Actions for ${report.title}`}>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDelete(report)}
                  >
                    <Trash2 />
                    Delete
                  </DropdownMenuItem>
                </RowActionsMenu>
              );
              return (
                <TableRow key={report.id}>
                  {/* Phones show only this cell: it ends on the card's content edge. */}
                  <TableCell className="max-w-[420px] [overflow-wrap:anywhere] max-sm:pr-4">
                    {/* Phones: the menu sits on the title's row, tops aligned. */}
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to="/p/$projectId/reports/$reportId"
                        params={{ projectId, reportId: report.id }}
                        className="min-w-0 font-medium hover:underline"
                      >
                        {report.title}
                      </Link>
                      <span className="shrink-0 sm:hidden">{menu}</span>
                    </div>
                    {/* Phones: the report's details stack under its title instead of scrolling sideways. */}
                    <dl className={STACK.sm.list}>
                      <dt>Created by</dt>
                      <dd>{formatCreatedBy(report)}</dd>
                      <dt>Type</dt>
                      <dd>
                        {report.templateName ?? reportTypeName(report.skill)}
                      </dd>
                      <dt>Updated</dt>
                      <dd>{formatRelativeTime(report.updatedAt)}</dd>
                    </dl>
                  </TableCell>
                  <TableCell
                    className={cn(STACK.sm.column, "text-muted-foreground")}
                  >
                    {formatCreatedBy(report)}
                  </TableCell>
                  {/* The template the report was written from, else the skill's name
                    that produced it: what a reader needs to tell two reports
                    on the same site apart. */}
                  <TableCell
                    className={cn(STACK.sm.column, "text-muted-foreground")}
                  >
                    {report.templateName ?? reportTypeName(report.skill)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      STACK.sm.column,
                      "whitespace-nowrap text-muted-foreground",
                    )}
                  >
                    {formatRelativeTime(report.updatedAt)}
                  </TableCell>
                  <TableCell className={cn(STACK.sm.column, "w-10 text-right")}>
                    {menu}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>
      {reports.length === REPORT_APP_LIST_LIMIT ? (
        <p className="text-xs text-muted-foreground">
          Showing the {REPORT_APP_LIST_LIMIT} most recent reports.
        </p>
      ) : null}
    </div>
  );
}
