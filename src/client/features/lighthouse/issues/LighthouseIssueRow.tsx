import { useState, type ReactNode } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { ms } from "@/client/design/audit/auditReportFormat";
import { TableCell, TableRow } from "@/client/components/ui/table";
import { STACK } from "@/client/components/table/stacked";
import { SeverityBadge, severityLabel } from "@/client/features/audit/shared";
import type { LighthouseIssue } from "./types";
import { categoryLabel } from "./utils";

export function LighthouseIssueRow({ issue }: { issue: LighthouseIssue }) {
  const [open, setOpen] = useState(false);
  const hasDetails = !!(issue.description || issue.items.length > 0);
  // One markup for the Impact column and its phone entry; a 0 shows nothing, so 0/0 is no impact.
  const impact =
    (issue.impactMs ?? 0) > 0 || (issue.impactBytes ?? 0) > 0 ? (
      <>
        {issue.impactMs ? formatMs(issue.impactMs) : null}
        {issue.impactMs && issue.impactBytes ? " / " : null}
        {issue.impactBytes ? formatBytes(issue.impactBytes) : null}
      </>
    ) : null;

  return (
    <>
      <TableRow
        className={hasDetails ? "cursor-pointer" : undefined}
        onClick={() => hasDetails && setOpen(!open)}
      >
        <TableCell className="py-3 max-sm:pr-0">
          {hasDetails ? (
            <ChevronRight
              className={`size-3.5 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`}
            />
          ) : null}
        </TableCell>
        <TableCell className="py-3">
          {/* Phones show the icon only, so the Issue column gets the width. */}
          <SeverityBadge
            severity={issue.severity}
            title={severityLabel(issue.severity)}
          >
            <span className="max-sm:sr-only">
              {severityLabel(issue.severity)}
            </span>
          </SeverityBadge>
        </TableCell>
        <TableCell className={`py-3 ${STACK.md.inset}`}>
          <div>
            <p className="font-medium text-sm leading-snug">{issue.title}</p>
            {issue.displayValue ? (
              <p className="text-xs text-muted-foreground mt-0.5">
                {issue.displayValue}
              </p>
            ) : null}
            {/* Below md, Category, Impact and Score stack under the issue instead of hiding. */}
            <dl className={STACK.md.list}>
              <dt>Category</dt>
              <dd>{categoryLabel(issue.category)}</dd>
              {impact ? (
                <>
                  <dt>Impact</dt>
                  <dd className="tabular-nums">{impact}</dd>
                </>
              ) : null}
              {issue.score != null ? (
                <>
                  <dt>Score</dt>
                  <dd className="tabular-nums">{issue.score}</dd>
                </>
              ) : null}
            </dl>
          </div>
        </TableCell>
        <TableCell className={`py-3 ${STACK.md.column}`}>
          <span className="text-xs text-muted-foreground">
            {categoryLabel(issue.category)}
          </span>
        </TableCell>
        <TableCell className={`py-3 ${STACK.md.column} text-right`}>
          {impact ? (
            <span className="text-xs tabular-nums whitespace-nowrap text-muted-foreground">
              {impact}
            </span>
          ) : null}
        </TableCell>
        <TableCell className={`py-3 ${STACK.md.column} text-right`}>
          {issue.score != null ? (
            <span className="text-xs tabular-nums text-muted-foreground">
              {issue.score}
            </span>
          ) : null}
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow className="hover:bg-transparent">
          <TableCell
            colSpan={6}
            className="pb-4 pt-2 pl-10 pr-4 sm:pl-[8.5rem]"
          >
            <div className="space-y-3">
              {issue.description ? (
                <div className="text-sm text-muted-foreground leading-relaxed">
                  {renderInlineMarkdown(issue.description)}
                </div>
              ) : null}
              {issue.items.length > 0 ? (
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium text-muted-foreground text-xs">
                    Affected items ({issue.items.length})
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    {issue.items.map((item, itemIndex) => (
                      <pre
                        key={`${issue.auditKey}-${itemIndex}`}
                        className="bg-muted p-2 rounded overflow-x-auto text-xs leading-relaxed"
                      >
                        {item}
                      </pre>
                    ))}
                  </div>
                </details>
              ) : null}
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function formatMs(value: number) {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}s`;
  return ms(value);
}

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function renderInlineMarkdown(markdown: string): ReactNode {
  const linkPattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match = linkPattern.exec(markdown);

  while (match) {
    const [raw, label, href] = match;
    const index = match.index;

    if (index > cursor) {
      nodes.push(markdown.slice(cursor, index));
    }

    // The last word and the icon wrap together, so the icon never sits alone.
    const lastSpace = label.lastIndexOf(" ") + 1;
    nodes.push(
      <a
        key={`${href}-${index}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-foreground underline underline-offset-4 hover:decoration-2"
      >
        {label.slice(0, lastSpace)}
        <span className="whitespace-nowrap">
          {label.slice(lastSpace)}
          <ExternalLink className="ml-1 inline size-3 align-baseline" />
        </span>
      </a>,
    );

    cursor = index + raw.length;
    match = linkPattern.exec(markdown);
  }

  if (cursor < markdown.length) {
    nodes.push(markdown.slice(cursor));
  }

  return nodes.length ? nodes : markdown;
}
