// Buying SAM from a card's Analyze with SAM: Stripe sends the buyer back to
// that page with the card named in `samCard`, and adds `samStart` after a
// purchase (not a cancel) so the card's analysis starts.
export const SAM_CARD_PARAM = "samCard";
export const SAM_START_PARAM = "samStart";

/** This page, as a path, with `card` to come back to. Reads `window`: call it on click. */
export function samCardReturnPath(card: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete(SAM_START_PARAM);
  url.searchParams.delete("bought");
  url.searchParams.set(SAM_CARD_PARAM, card);
  return url.pathname + url.search + url.hash;
}
