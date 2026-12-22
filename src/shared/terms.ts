import { formatLongDate } from "./format";

// The Terms a user accepts today, named by the date they take effect. Users
// on any other version see the accept banner.
export const CURRENT_TERMS_VERSION = "2026-11-24";
export const CURRENT_TERMS_EFFECTIVE_DATE = formatLongDate(
  CURRENT_TERMS_VERSION,
);

export { PRIVACY_URL, TERMS_URL } from "./branding";
