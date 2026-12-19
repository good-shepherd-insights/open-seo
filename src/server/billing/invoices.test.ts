import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoicesMock, receiptsMock } = vi.hoisted(() => ({
  invoicesMock: vi.fn(),
  receiptsMock: vi.fn(),
}));

vi.mock("@/server/billing-management/client", () => ({
  billing: { invoices: invoicesMock, setReceipts: receiptsMock },
}));

import {
  listOrganizationInvoices,
  setOrganizationInvoiceEmails,
} from "./invoices";

const owner = { organizationId: "org_1", role: "owner", userId: "user_1" };
const admin = { organizationId: "org_1", role: "admin", userId: "user_2" };

const invoice = (id: string, createdAt: number, pdfUrl: string | null) => ({
  id,
  plans: ["base-plan"],
  number: `NUM-${id}`,
  createdAt,
  periodStart: null,
  periodEnd: null,
  total: 20,
  currency: "usd",
  status: "paid",
  pdfUrl,
});

beforeEach(() => {
  invoicesMock.mockReset();
  receiptsMock.mockReset();
  invoicesMock.mockResolvedValue({
    hasMore: false,
    invoices: [
      invoice("in_topup", 1_000, "javascript:alert(1)"),
      invoice("in_renewal", 2_000, "https://pay.stripe.com/in_renewal/pdf"),
    ],
  });
});

describe("listOrganizationInvoices", () => {
  it("lists the organization's invoices newest first, with only safe PDF links", async () => {
    await expect(listOrganizationInvoices(owner)).resolves.toEqual({
      hasMore: false,
      invoices: [
        expect.objectContaining({
          id: "in_renewal",
          pdfUrl: "https://pay.stripe.com/in_renewal/pdf",
        }),
        expect.objectContaining({ id: "in_topup", pdfUrl: null }),
      ],
    });
    expect(invoicesMock).toHaveBeenCalledWith("org_1", expect.any(Number));
  });

  it("refuses a member without the billing permission", async () => {
    await expect(listOrganizationInvoices(admin)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(invoicesMock).not.toHaveBeenCalled();
  });
});

describe("setOrganizationInvoiceEmails", () => {
  it("sets receipts as the signed-in person", async () => {
    await setOrganizationInvoiceEmails(owner, false);

    expect(receiptsMock).toHaveBeenCalledWith(owner, false);
  });

  it("refuses a member without the billing permission", async () => {
    await expect(
      setOrganizationInvoiceEmails(admin, true),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(receiptsMock).not.toHaveBeenCalled();
  });
});
