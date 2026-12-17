import { INDEXNOW_MAX_URLS, type IndexNowOutcome } from "@/shared/indexnow";
import { readBoundedText } from "@/server/lib/scrape";

/** Shared endpoint: every participating engine gets each submission
 *  (indexnow.org/faq). Env INDEXNOW_ENDPOINT replaces it, for a stand-in on dev. */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
/** Our choice; faq: don't resend unchanged URLs. */
export const INDEXNOW_REPEAT_WINDOW_MS = 10 * 60_000;
/** Floor under Retry-After. */
export const INDEXNOW_MIN_COOLDOWN_MS = 10 * 60_000;
/**
 * 3 tries on 5xx/no answer, kept short: one host's send (10 s key check,
 * three 10 s tries and these waits) takes at most about 60 s, and hosts are
 * sent at the same time, so a request ends inside Cloudflare's 100 s limit.
 */
const INDEXNOW_RETRY_DELAYS_MS = [5_000, 15_000] as const;
const REQUEST_TIMEOUT_MS = 10_000;
const LOGGED_BODY_CHARS = 200;

type LeftOutReason = "off_site" | "duplicate";

export interface IndexNowBatch {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

interface PostDeps {
  endpoint: string;
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
}

export function keyFileUrl(host: string, key: string): string {
  return `https://${host}/${key}.txt`;
}

/**
 * Groups http(s) URLs on the domain or its subdomains by host, hash stripped.
 * Everything else, and repeats, is left out with the reason.
 */
export function groupByHost(domain: string, urls: readonly string[]) {
  const hosts = new Map<string, string[]>();
  const leftOut: { url: string; reason: LeftOutReason }[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const url = URL.parse(raw.trim());
    const host = url?.hostname ?? "";
    if (
      !url ||
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      (host !== domain && !host.endsWith(`.${domain}`))
    ) {
      leftOut.push({ url: raw, reason: "off_site" });
      continue;
    }
    url.hash = "";
    const normalized = url.toString();
    if (seen.has(normalized)) {
      leftOut.push({ url: raw, reason: "duplicate" });
      continue;
    }
    seen.add(normalized);
    const list = hosts.get(host) ?? [];
    list.push(normalized);
    hosts.set(host, list);
  }
  return { hosts, leftOut };
}

export function toBatches(
  host: string,
  key: string,
  urls: readonly string[],
): IndexNowBatch[] {
  const keyLocation = keyFileUrl(host, key);
  const batches: IndexNowBatch[] = [];
  for (let i = 0; i < urls.length; i += INDEXNOW_MAX_URLS) {
    batches.push({
      host,
      key,
      keyLocation,
      urlList: urls.slice(i, i + INDEXNOW_MAX_URLS),
    });
  }
  return batches;
}

/** Response codes from indexnow.org/documentation; "retry" means try again. */
export function classify(status: number): IndexNowOutcome | "retry" {
  switch (status) {
    case 200:
      return "received";
    case 202:
      return "key_pending";
    case 403:
      return "key_rejected";
    case 422:
      return "wrong_host";
    case 429:
      return "rate_limited";
    default:
      return status >= 500 ? "retry" : "bad_request";
  }
}

/** Retry-After (RFC 9110 §10.2.3: delta-seconds or HTTP-date), never sooner than the floor. */
export function retryAt(headers: Headers, now: Date): Date {
  const value = headers.get("retry-after")?.trim() ?? "";
  const floor = now.getTime() + INDEXNOW_MIN_COOLDOWN_MS;
  const asked = /^\d+$/.test(value)
    ? now.getTime() + Number(value) * 1000
    : Date.parse(value);
  return new Date(Number.isNaN(asked) ? floor : Math.max(asked, floor));
}

/** One POST; the response's status and headers, or null when nothing answered. */
async function postOnce(
  batch: IndexNowBatch,
  body: string,
  { endpoint, fetch }: PostDeps,
): Promise<{ status: number; headers: Headers } | null> {
  let response: Response;
  try {
    // Called unbound: Workers' fetch throws "Illegal invocation" when called
    // as a method of another object (deps.fetch(...)).
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    console.warn(`indexnow.submit network error for ${batch.host}`, error);
    return null;
  }
  // Drain or cancel the body so the connection is released.
  if (response.ok) {
    void response.body?.cancel().catch(() => {});
  } else {
    const detail = await readBoundedText(response).catch(() => null);
    console.warn(
      `indexnow.submit HTTP ${response.status} for ${batch.host}: ${detail?.slice(0, LOGGED_BODY_CHARS) ?? ""}`,
    );
  }
  return { status: response.status, headers: response.headers };
}

/**
 * Sends one batch. 5xx and no answer are tried again after each of
 * INDEXNOW_RETRY_DELAYS_MS; every other answer is final.
 */
export async function postBatch(
  batch: IndexNowBatch,
  deps: PostDeps,
): Promise<{
  outcome: IndexNowOutcome;
  httpStatus: number | null;
  retryAt: Date | null;
}> {
  const body = JSON.stringify(batch);
  let httpStatus: number | null = null;
  for (let attempt = 0; ; attempt++) {
    const answer = await postOnce(batch, body, deps);
    if (answer) {
      httpStatus = answer.status;
      const outcome = classify(answer.status);
      if (outcome !== "retry") {
        return {
          outcome,
          httpStatus,
          retryAt:
            outcome === "rate_limited"
              ? retryAt(answer.headers, deps.now())
              : null,
        };
      }
    }
    const delay = INDEXNOW_RETRY_DELAYS_MS[attempt];
    if (delay === undefined) {
      return { outcome: "unreachable", httpStatus, retryAt: null };
    }
    await deps.sleep(delay);
  }
}
