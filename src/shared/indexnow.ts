import { PRODUCT_NAME } from "@/shared/branding";

/** Website builders the IndexNow setup asks about, in the order shown. */
export const INDEXNOW_BUILDERS = [
  "wix",
  "shopify",
  "godaddy",
  "duda",
  "wordpress",
  "squarespace",
  "webflow",
  "other",
] as const;
export type IndexNowBuilder = (typeof INDEXNOW_BUILDERS)[number];

/** Each builder's name as its maker writes it, for copy. */
export const INDEXNOW_BUILDER_NAMES: Record<IndexNowBuilder, string> = {
  wix: "Wix",
  shopify: "Shopify",
  godaddy: "GoDaddy",
  duda: "Duda",
  wordpress: "WordPress",
  squarespace: "Squarespace",
  webflow: "Webflow",
  other: "Other or custom",
};

/** Per-request URL cap (indexnow.org/documentation). */
export const INDEXNOW_MAX_URLS = 10_000;

/** Hosts (the domain and its subdomains) one list sends for: bounds a
 *  request's outbound fetches (per host, a key check and up to 3 tries). */
export const INDEXNOW_MAX_HOSTS = 10;

/** Builders that already send to IndexNow themselves
 *  (bing.com/indexnow/getstarted), so a second sender would only repeat them. */
export const BUILT_IN_BUILDERS: readonly IndexNowBuilder[] = [
  "wix",
  "shopify",
  "godaddy",
  "duda",
];

/** Builders that can't host a file at the site root. */
export const NO_FILE_BUILDERS: readonly IndexNowBuilder[] = [
  "squarespace",
  "webflow",
];

/** Who sent a list: the app (a person who ticked the box), SAM, the REST
 *  API, or another MCP client. */
export const INDEXNOW_SOURCES = ["app", "sam", "api", "mcp"] as const;
export type IndexNowSource = (typeof INDEXNOW_SOURCES)[number];

/** What IndexNow answered (indexnow.org/documentation). */
export const INDEXNOW_OUTCOMES = [
  "received", // 200
  "key_pending", // 202: received, key file still being checked
  "bad_request", // 400 and other refusals
  "key_rejected", // 403
  "wrong_host", // 422
  "rate_limited", // 429
  "unreachable", // 5xx or no answer after every try
] as const;
export type IndexNowOutcome = (typeof INDEXNOW_OUTCOMES)[number];

/** Answers that mean IndexNow took the list: it counts as sent. */
export const INDEXNOW_TAKEN_OUTCOMES: readonly IndexNowOutcome[] = [
  "received",
  "key_pending",
];

/** A stored list's state: "sending" until IndexNow answers, "interrupted"
 *  when the send stopped before an answer was saved. */
export const INDEXNOW_SUBMISSION_STATES = [
  "sending",
  "interrupted",
  ...INDEXNOW_OUTCOMES,
] as const;
export type IndexNowSubmissionState =
  (typeof INDEXNOW_SUBMISSION_STATES)[number];

/**
 * What a person ticks before the app sends. The version is stored with every
 * list; change it whenever the wording changes. `{site}` is the project's
 * domain.
 */
export const INDEXNOW_ATTESTATION = {
  version: "indexnow-2026-12-17",
  text: `I confirm I own or manage {site} and have the right to submit these pages, and that each one was added, changed or removed. I understand a false submission can get my account removed from ${PRODUCT_NAME}.`,
} as const;
