import { z } from "zod";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_MIN_COOLDOWN_MS,
  classify,
  groupByHost,
  postBatch,
  retryAt,
  toBatches,
  type IndexNowBatch,
} from "./indexNowProtocol";

const NOW = new Date("2026-12-16T12:00:00Z");
const FLOOR = NOW.getTime() + INDEXNOW_MIN_COOLDOWN_MS;

describe("groupByHost", () => {
  it("groups the domain and its subdomains and leaves the rest out", () => {
    const { hosts, leftOut } = groupByHost("example.com", [
      "https://example.com/a",
      " https://www.example.com/b ",
      "http://blog.example.com/c",
      "https://example.com/a#top",
      "https://example.com/a",
      "https://notexample.com/x",
      "https://other.org/y",
      "ftp://example.com/z",
      "not a url",
    ]);
    expect([...hosts]).toEqual([
      ["example.com", ["https://example.com/a"]],
      ["www.example.com", ["https://www.example.com/b"]],
      ["blog.example.com", ["http://blog.example.com/c"]],
    ]);
    expect(leftOut).toEqual([
      { url: "https://example.com/a#top", reason: "duplicate" },
      { url: "https://example.com/a", reason: "duplicate" },
      { url: "https://notexample.com/x", reason: "off_site" },
      { url: "https://other.org/y", reason: "off_site" },
      { url: "ftp://example.com/z", reason: "off_site" },
      { url: "not a url", reason: "off_site" },
    ]);
  });
});

describe("toBatches", () => {
  it("splits into chunks of 10,000 with the key file location", () => {
    const urls = Array.from(
      { length: 10_001 },
      (_, i) => `https://example.com/${i}`,
    );
    const batches = toBatches("example.com", "k1", urls);
    expect(batches.map((b) => b.urlList.length)).toEqual([10_000, 1]);
    expect(batches[1]).toEqual({
      host: "example.com",
      key: "k1",
      keyLocation: "https://example.com/k1.txt",
      urlList: ["https://example.com/10000"],
    });
  });
});

describe("classify", () => {
  it.each([
    [200, "received"],
    [202, "key_pending"],
    [400, "bad_request"],
    [403, "key_rejected"],
    [404, "bad_request"],
    [422, "wrong_host"],
    [429, "rate_limited"],
    [500, "retry"],
    [503, "retry"],
  ] as const)("%i -> %s", (status, outcome) => {
    expect(classify(status)).toBe(outcome);
  });
});

describe("retryAt", () => {
  const at = (value?: string) =>
    retryAt(
      new Headers(value === undefined ? {} : { "retry-after": value }),
      NOW,
    ).getTime();

  it("reads delta-seconds", () => {
    expect(at("3600")).toBe(NOW.getTime() + 3_600_000);
  });
  it("reads an HTTP-date", () => {
    expect(at("Wed, 16 Dec 2026 14:00:00 GMT")).toBe(
      Date.parse("2026-12-16T14:00:00Z"),
    );
  });
  it("never goes below the floor", () => {
    expect(at("30")).toBe(FLOOR);
  });
  it("uses the floor when missing or garbage", () => {
    expect(at()).toBe(FLOOR);
    expect(at("soon")).toBe(FLOOR);
  });
});

describe("postBatch", () => {
  const batch: IndexNowBatch = {
    host: "example.com",
    key: "k1",
    keyLocation: "https://example.com/k1.txt",
    urlList: ["https://example.com/a"],
  };
  const sleep = vi.fn((_ms: number) => Promise.resolve());
  const send = (...answers: (Response | Error)[]) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const answer of answers) {
      if (answer instanceof Error) fetch.mockRejectedValueOnce(answer);
      else fetch.mockResolvedValueOnce(answer);
    }
    return fetch;
  };
  const run = (fetch: typeof globalThis.fetch) =>
    postBatch(batch, {
      endpoint: INDEXNOW_ENDPOINT,
      fetch,
      sleep,
      now: () => NOW,
    });

  beforeEach(() => {
    sleep.mockClear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("sends the batch as JSON to the shared endpoint", async () => {
    const fetch = send(new Response(null, { status: 200 }));
    expect(await run(fetch)).toEqual({
      outcome: "received",
      httpStatus: 200,
      retryAt: null,
    });
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(INDEXNOW_ENDPOINT);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "content-type": "application/json; charset=utf-8",
    });
    expect(JSON.parse(z.string().parse(init?.body))).toEqual(batch);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("calls fetch unbound, as Workers requires", async () => {
    const fetch = vi.fn(function (this: unknown) {
      if (this !== undefined) throw new TypeError("Illegal invocation");
      return Promise.resolve(new Response(null, { status: 200 }));
    });
    expect((await run(fetch)).outcome).toBe("received");
  });

  it("retries a 503 after 5 s", async () => {
    const fetch = send(
      new Response("busy", { status: 503 }),
      new Response(null, { status: 200 }),
    );
    expect((await run(fetch)).outcome).toBe("received");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls).toEqual([[5_000]]);
  });

  it("gives up after three 503s", async () => {
    const fetch = send(
      new Response(null, { status: 503 }),
      new Response(null, { status: 503 }),
      new Response(null, { status: 503 }),
    );
    expect(await run(fetch)).toEqual({
      outcome: "unreachable",
      httpStatus: 503,
      retryAt: null,
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[5_000], [15_000]]);
  });

  it("retries a network error", async () => {
    const fetch = send(
      new TypeError("fetch failed"),
      new Response(null, { status: 202 }),
    );
    expect(await run(fetch)).toEqual({
      outcome: "key_pending",
      httpStatus: 202,
      retryAt: null,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports unreachable with no status when nothing answers", async () => {
    const error = new DOMException("timed out", "TimeoutError");
    const fetch = send(error, error, error);
    expect(await run(fetch)).toEqual({
      outcome: "unreachable",
      httpStatus: null,
      retryAt: null,
    });
  });

  it.each([
    [400, "bad_request"],
    [403, "key_rejected"],
    [422, "wrong_host"],
  ] as const)("never retries %i", async (status, outcome) => {
    const fetch = send(new Response("no", { status }));
    expect(await run(fetch)).toEqual({
      outcome,
      httpStatus: status,
      retryAt: null,
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(sleep).not.toHaveBeenCalled();
  });

  it("returns rate_limited with the Retry-After time", async () => {
    const fetch = send(
      new Response(null, { status: 429, headers: { "retry-after": "3600" } }),
    );
    expect(await run(fetch)).toEqual({
      outcome: "rate_limited",
      httpStatus: 429,
      retryAt: new Date(NOW.getTime() + 3_600_000),
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
