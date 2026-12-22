import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { Download, ReceiptText } from "lucide-react";
import { EmptyState } from "@/client/components/EmptyState";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { buttonVariants } from "@/client/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/client/components/ui/field";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Switch } from "@/client/components/ui/switch";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { CardTable } from "@/client/features/dashboard/cardParts";
import { STACK } from "@/client/components/table/stacked";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { queryClient } from "@/client/tanstack-db";
import {
  listBillingInvoices,
  setInvoiceEmails,
} from "@/serverFunctions/billing";

const dateFormat: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

function formatDate(epochMs: number) {
  return new Date(epochMs).toLocaleDateString(undefined, dateFormat);
}

function formatAmount(total: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(total);
}

const invoicesQueryOptions = queryOptions({
  queryKey: ["billing", "invoices"],
  queryFn: () => listBillingInvoices(),
});

/** Invoice emails and the newest invoices, the billing Invoices tab.
 *  Owner-only at the call site, as the server enforces: invoices show the
 *  billing address. */
export function BillingInvoices({
  invoiceEmailsEnabled,
}: {
  invoiceEmailsEnabled: boolean;
}) {
  return (
    <div className="space-y-4">
      <InvoiceEmailsToggle invoiceEmailsEnabled={invoiceEmailsEnabled} />
      <InvoiceTable />
    </div>
  );
}

function InvoiceEmailsToggle({
  invoiceEmailsEnabled,
}: {
  invoiceEmailsEnabled: boolean;
}) {
  const mutation = useMutation({
    mutationFn: (enabled: boolean) => setInvoiceEmails({ data: { enabled } }),
    // The error shows inline under the switch.
    meta: { errorToast: false },
    onSuccess: (_, enabled) => {
      queryClient.setQueryData(billingAccountQueryOptions().queryKey, (prev) =>
        prev ? { ...prev, invoiceEmailsEnabled: enabled } : prev,
      );
    },
  });

  const checked = mutation.isPending
    ? mutation.variables
    : invoiceEmailsEnabled;

  return (
    <Field>
      <div className="flex items-center gap-2">
        <Switch
          id="billing-invoice-emails"
          checked={checked}
          disabled={mutation.isPending}
          onCheckedChange={(enabled) => mutation.mutate(enabled)}
        />
        <FieldLabel htmlFor="billing-invoice-emails">
          Email me a receipt for each invoice
        </FieldLabel>
      </div>
      <FieldDescription>
        Stripe sends the receipt to the billing email on your account after each
        payment.
      </FieldDescription>
      {mutation.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getStandardErrorMessage(
            mutation.error,
            "We couldn't save this setting. Please try again.",
          )}
        </p>
      ) : null}
    </Field>
  );
}

function InvoiceTable() {
  const invoicesQuery = useQuery(invoicesQueryOptions);

  if (invoicesQuery.isPending) {
    return (
      <div aria-busy className="space-y-2">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    );
  }

  if (invoicesQuery.isError) {
    return (
      <QueryError
        error={invoicesQuery.error}
        fallback="We couldn't load your invoices. Please try again."
        onRetry={() => void invoicesQuery.refetch()}
        isRetrying={invoicesQuery.isFetching}
      />
    );
  }

  const { invoices, hasMore } = invoicesQuery.data;

  if (invoices.length === 0) {
    return (
      <EmptyState
        variant="plain"
        icon={ReceiptText}
        title="No invoices yet"
        description="Invoices for your plan and credit purchases show up here."
      />
    );
  }

  return (
    <div className="space-y-2">
      {/* Phones show only the first cell, so it ends flush with the card text. */}
      <CardTable className="max-sm:[&_td:first-child]:pr-0">
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead className={STACK.sm.column}>Date</TableHead>
            <TableHead className={STACK.sm.column}>Billing period</TableHead>
            <TableHead className={`${STACK.sm.column} text-right`}>
              Amount
            </TableHead>
            <TableHead className={STACK.sm.column}>Status</TableHead>
            <TableHead className={STACK.sm.column}>
              <span className="sr-only">Download</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => {
            const date = formatDate(invoice.createdAt);
            const period =
              invoice.periodStart !== null && invoice.periodEnd !== null
                ? `${formatDate(invoice.periodStart)} – ${formatDate(invoice.periodEnd)}`
                : "—";
            const amount = formatAmount(invoice.total, invoice.currency);
            const status = (
              <Badge
                className="capitalize"
                variant={
                  invoice.status === "paid"
                    ? "success"
                    : invoice.status === "open"
                      ? "warning"
                      : invoice.status === "uncollectible"
                        ? "destructive"
                        : "secondary"
                }
              >
                {invoice.status}
              </Badge>
            );
            const pdf = (className?: string) =>
              invoice.pdfUrl ? (
                <a
                  href={invoice.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  // Joined, not cn(): merging would drop the variant's transparent border.
                  className={`${buttonVariants({ variant: "outline", size: "sm" })} ${className ?? ""}`}
                  aria-label={`Download ${invoice.number ?? "invoice"} PDF`}
                >
                  <Download />
                  PDF
                </a>
              ) : null;
            return (
              <TableRow key={invoice.id}>
                <TableCell className="font-medium">
                  {/* Phones: PDF sits on the invoice's row, so the table fits the card. */}
                  <div className="flex items-start justify-between gap-3">
                    {invoice.number ?? "—"}
                    {/* The 28px button gets a 44px tap area; its text ends on the card edge. */}
                    {pdf(
                      "relative after:absolute after:inset-x-0 after:-inset-y-2 max-sm:pr-0 sm:hidden",
                    )}
                  </div>
                  {/* Phones: the values stack under the invoice instead of scrolling sideways. */}
                  <dl className={STACK.sm.list}>
                    <dt>Date</dt>
                    <dd>{date}</dd>
                    <dt>Billing period</dt>
                    <dd>{period}</dd>
                    <dt>Amount</dt>
                    <dd className="whitespace-nowrap tabular-nums">{amount}</dd>
                    <dt>Status</dt>
                    <dd>{status}</dd>
                  </dl>
                </TableCell>
                <TableCell className={`${STACK.sm.column} whitespace-nowrap`}>
                  {date}
                </TableCell>
                <TableCell className={`${STACK.sm.column} whitespace-nowrap`}>
                  {period}
                </TableCell>
                <TableCell
                  className={`${STACK.sm.column} text-right tabular-nums`}
                >
                  {amount}
                </TableCell>
                <TableCell className={STACK.sm.column}>{status}</TableCell>
                <TableCell className={`${STACK.sm.column} text-right`}>
                  {pdf()}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </CardTable>
      {hasMore ? (
        <p className="text-xs text-muted-foreground">
          Showing your newest invoices. Find older invoices under Manage
          subscription.
        </p>
      ) : null}
    </div>
  );
}
