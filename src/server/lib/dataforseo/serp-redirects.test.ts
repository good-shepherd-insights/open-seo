import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: vi.fn(async () => undefined),
  getRequiredEnvValue: vi.fn(async () => "test-api-key"),
}));

import {
  fetchLiveSerp,
  fetchSerpTaskResult,
} from "@/server/lib/dataforseo/serp";

describe("google.com/goto redirects", () => {
  const gotoItems = [
    {
      type: "organic",
      domain: "google.com",
      url: "https://google.com/goto?url=CAES",
      breadcrumb: "https://www.ricelawmd.com › car-accidents",
    },
    {
      type: "organic",
      domain: "google.com",
      url: "https://www.google.com/goto?url=CAEX",
      breadcrumb: "230+ comments · 2 years ago",
    },
    { type: "organic", domain: "example.com", url: "https://example.com/a" },
  ];
  const respond = (path: string[]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          status_code: 20000,
          tasks: [
            {
              id: "task-a",
              status_code: 20000,
              cost: 0.002,
              path,
              result: [{ items: gotoItems }],
            },
          ],
        }),
      ),
    );
  const expected = [
    {
      url: null,
      redirectUrl: "https://google.com/goto?url=CAES",
      domain: "ricelawmd.com",
    },
    {
      url: null,
      redirectUrl: "https://www.google.com/goto?url=CAEX",
      domain: null,
    },
    { url: "https://example.com/a", domain: "example.com" },
  ];

  it("never returns a redirect as a live result's url", async () => {
    respond(["v3", "serp", "google", "organic", "live", "advanced"]);
    const { data } = await fetchLiveSerp({
      keyword: "alpha",
      locationCode: 2840,
      languageCode: "en",
    });
    expect(data).toMatchObject(expected);
  });

  it("never returns a redirect as a queued result's url", async () => {
    respond(["v3", "serp", "google", "organic", "task_get", "advanced"]);
    const outcome = await fetchSerpTaskResult("task-a");
    expect(outcome).toMatchObject({ status: "completed", items: expected });
  });
});
