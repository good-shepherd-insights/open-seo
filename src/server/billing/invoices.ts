import { sort } from "remeda";
import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { billing } from "@/server/billing-management/client";
import { safeHttpUrl } from "@/shared/safe-url";

type BillingCaller = Pick<
  EnsuredUserContext,
  "organizationId" | "role" | "userId"
>;

/** The newest invoices the billing page lists. Older ones stay in the Stripe
 *  billing portal. Each row costs one Stripe lookup, so keep this small. */
const INVOICE_PAGE_SIZE = 12;

type BillingInvoice = {
  id: string;
  /** Stripe's invoice number, as printed on the PDF. */
  number: string | null;
  createdAt: number;
  /** The billing period of the invoice's lines, in epoch ms. Null on one-off
   *  purchases such as top-ups. */
  periodStart: number | null;
  periodEnd: number | null;
  /** Major units (dollars). */
  total: number;
  currency: string;
  status: string;
  pdfUrl: string | null;
};

export async function listOrganizationInvoices(caller: BillingCaller) {
  // Invoices show the billing address, so they follow the billing permission.
  requireOrgPermission(caller, { billing: ["manage"] });
  const { invoices, hasMore } = await billing.invoices(
    caller.organizationId,
    INVOICE_PAGE_SIZE,
  );
  return {
    invoices: sort(
      invoices.map(
        (invoice): BillingInvoice => ({
          ...invoice,
          pdfUrl: safeHttpUrl(invoice.pdfUrl),
        }),
      ),
      (a, b) => b.createdAt - a.createdAt,
    ),
    hasMore,
  };
}

/** Stripe emails a receipt for each paid invoice to the billing email. */
export async function setOrganizationInvoiceEmails(
  caller: BillingCaller,
  enabled: boolean,
) {
  requireOrgPermission(caller, { billing: ["manage"] });
  await billing.setReceipts(caller, enabled);
}
