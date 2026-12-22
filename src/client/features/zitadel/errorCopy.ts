import { PRODUCT_NAME } from "@/shared/branding";

/**
 * /auth-error copy for Zitadel sign-in refusals (src/server/zitadel), where
 * the generic copy would send people to sign-in options that are off. One
 * cause per code.
 */
export function zitadelErrorCopy(code: string | undefined) {
  switch (code) {
    // getUserInfo: the sign-in carried no verified email or no company.
    case "user_info_is_missing":
      return {
        title: "Your sign-in is missing details",
        description: `${PRODUCT_NAME} needs a verified email and a company on your account. Verify your email, then sign in again.`,
      };
    case "zitadel_no_role":
      return {
        title: `Your company hasn't added ${PRODUCT_NAME} for you`,
        description: `Your sign-in worked, but your company hasn't given you ${PRODUCT_NAME} access. Ask your company's owner to add you.`,
      };
    case "zitadel_owner_first":
      return {
        title: "Your company's owner signs in first",
        description: `${PRODUCT_NAME} sets your company up when its owner first signs in. Ask them to sign in, then try again.`,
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
    case "billing_unavailable":
      return {
        title: "Sign-in couldn't finish",
        description: "Billing didn't answer. Try signing in again shortly.",
      };
    default:
      return null;
  }
}
