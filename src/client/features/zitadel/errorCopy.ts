import { PRODUCT_NAME } from "@/shared/branding";

/**
 * /auth-error copy for Zitadel sign-in refusals (src/server/zitadel), where
 * the generic copy would send people to sign-in options that are off.
 */
export function zitadelErrorCopy(code: string | undefined) {
  switch (code) {
    // Refused before any account (canJoin): no role, owner not in yet, or a
    // full plan; Better Auth reports all three as user_info_is_missing.
    case "user_info_is_missing":
    case "zitadel_owner_first":
      return {
        title: `No ${PRODUCT_NAME} access yet`,
        description: `Your company hasn't given you ${PRODUCT_NAME} access, its owner hasn't signed in yet, or its plan is full. Ask your company's admin.`,
      };
    case "plan_limit_reached":
      return {
        title: "Your company's plan is full",
        description: `Ask your company's owner to upgrade ${PRODUCT_NAME} before you join.`,
      };
    // An account from before Zitadel with this email: never joined by email.
    case "account_not_linked":
    case "zitadel_identity_invalid":
      return {
        title: "This sign-in can't be used",
        description: `It doesn't match an existing ${PRODUCT_NAME} account. Ask your company's admin to move that account to this sign-in.`,
      };
    default:
      return null;
  }
}
