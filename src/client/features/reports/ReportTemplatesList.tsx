import { LayoutTemplate, Pencil, Trash2 } from "lucide-react";
import { cn } from "cn";
import { EmptyState } from "@/client/components/EmptyState";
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
import { formatRelativeTime } from "@/client/lib/relative-time";
import { STACK } from "@/client/components/table/stacked";
import { REPORT_BLOCKS } from "@/shared/report-blocks";
import type { ReportTemplate } from "@/types/schemas/report-templates";

export function ReportTemplatesList({
  templates,
  onEdit,
  onDelete,
}: {
  templates: ReportTemplate[];
  onEdit: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
}) {
  if (templates.length === 0) {
    return (
      <EmptyState
        icon={LayoutTemplate}
        title="No templates yet"
        description="A template is a report layout made of blocks: numbers, charts and tables from your saved results, and the words SAM writes. Start from the Monthly ranking report or make your own."
      />
    );
  }

  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className={STACK.sm.column}>Who it’s for</TableHead>
            <TableHead className={STACK.sm.column}>Blocks</TableHead>
            <TableHead className={STACK.sm.column}>Updated</TableHead>
            <TableHead className={STACK.sm.column} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {templates.map((template) => {
            const blocks = template.blocks
              .filter((block) => block.type !== "page_break")
              .map((block) => block.title || REPORT_BLOCKS[block.type].label)
              .join(", ");
            const menu = (
              <RowActionsMenu label={`Actions for ${template.name}`}>
                <DropdownMenuItem onClick={() => onEdit(template)}>
                  <Pencil />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onDelete(template)}
                >
                  <Trash2 />
                  Delete
                </DropdownMenuItem>
              </RowActionsMenu>
            );
            return (
              <TableRow key={template.id}>
                {/* Phones show only this cell: it ends on the card's content edge. */}
                <TableCell className="[overflow-wrap:anywhere] max-sm:pr-4">
                  {/* Phones: the menu sits on the name's row, tops aligned. */}
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      className="min-w-0 text-left font-medium hover:underline"
                      onClick={() => onEdit(template)}
                    >
                      {template.name}
                    </button>
                    <span className="shrink-0 sm:hidden">{menu}</span>
                  </div>
                  {/* Phones: the template's details stack under its name instead of scrolling sideways. */}
                  <dl className={STACK.sm.list}>
                    <dt>Who it’s for</dt>
                    <dd>{template.description}</dd>
                    <dt>Blocks</dt>
                    <dd>{blocks}</dd>
                    <dt>Updated</dt>
                    <dd>{formatRelativeTime(template.updatedAt)}</dd>
                  </dl>
                </TableCell>
                <TableCell
                  className={cn(
                    STACK.sm.column,
                    "max-w-[420px] text-muted-foreground",
                  )}
                >
                  {template.description}
                </TableCell>
                <TableCell
                  className={cn(
                    STACK.sm.column,
                    "max-w-[320px] text-muted-foreground",
                  )}
                >
                  {blocks}
                </TableCell>
                <TableCell
                  className={cn(
                    STACK.sm.column,
                    "whitespace-nowrap text-muted-foreground",
                  )}
                >
                  {formatRelativeTime(template.updatedAt)}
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
  );
}
