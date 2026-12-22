import { z } from "zod";
import { formatUsd } from "@/shared/billing";
import { PRODUCT_NAME } from "@/shared/branding";

/** The most a person may let one agent wallet or session key spend, in USD. */
export const MAX_SPEND_CAP_USD = 10_000;

/** A spend cap as typed in a form: empty for none, else up to the maximum. */
export const spendCapField = z
  .string()
  .trim()
  .refine(
    (value) => {
      const cap = Number(value);
      return value === "" || (cap > 0 && cap <= MAX_SPEND_CAP_USD);
    },
    `Enter an amount up to ${formatUsd(MAX_SPEND_CAP_USD)}`,
  );

/**
 * What an agent's wallet signs to be approved: proof the person adding the
 * address controls it, bound to that person so the signature can't be reused
 * to approve the wallet for anyone else.
 */
export function agentWalletApprovalMessage(userId: string) {
  return `Approve this wallet as an agent of ${PRODUCT_NAME} user ${userId}.`;
}
