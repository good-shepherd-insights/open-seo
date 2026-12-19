import { z } from "zod";

// Apart from ./client, which reaches the database: pure code parses with it.
const autoTopUpSchema = z.object({
  enabled: z.boolean(),
  threshold: z.number(),
  quantity: z.number(),
  maxPurchasesPerMonth: z.number(),
  budget: z.object({ limit: z.number(), used: z.number() }).nullable(),
  failure: z.object({ reason: z.string(), at: z.number() }).nullable(),
});

export const accountSchema = z.object({
  plans: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      status: z.string(),
      priced: z.boolean(),
      pastDue: z.boolean(),
      canceledAt: z.number().nullable(),
    }),
  ),
  purchases: z.array(z.string()),
  flags: z.record(z.string(), z.object({ plan: z.string().nullable() })),
  balances: z.record(
    z.string(),
    z.object({
      granted: z.number(),
      remaining: z.number(),
      unlimited: z.boolean(),
      resetsAt: z.number().nullable(),
      grants: z.record(z.string(), z.number()),
    }),
  ),
  receipts: z.boolean(),
  hasPaymentMethod: z.boolean(),
  autoTopUps: z.record(z.string(), autoTopUpSchema),
});
export type BillingAccount = z.infer<typeof accountSchema>;
