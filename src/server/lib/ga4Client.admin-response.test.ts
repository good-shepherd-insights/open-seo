import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGa4AdminClient } from "./ga4Client";
import { Ga4MalformedResponseError } from "./ga4Errors";

const mocks = vi.hoisted(() => ({
  getAccessToken: vi.fn(),
  fetch: vi.fn<typeof fetch>(),
}));

vi.mock("@/server/features/google/googleOAuth", () => ({
  getGoogleAccessToken: mocks.getAccessToken,
}));

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status });
}

// Google's Admin API leaves fields at their default value out of the JSON
// (ProtoJSON), so parsing must default them rather than fail the health check.
describe("ga4Client admin API responses", () => {
  beforeEach(() => {
    mocks.getAccessToken.mockResolvedValue("ga4_tok");
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("reads measurement settings when Google omits fields at their default value", async () => {
    mocks.fetch
      .mockResolvedValueOnce(
        jsonResponse({
          dataStreams: [
            { name: "properties/11/dataStreams/22", type: "WEB_DATA_STREAM" },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(
        jsonResponse({
          keyEvents: [
            { eventName: "purchase", defaultValue: { currencyCode: "USD" } },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          customDimensions: [{ parameterName: "plan", scope: "EVENT" }],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ customMetrics: [{ parameterName: "credits" }] }),
      );
    const client = createGa4AdminClient({
      userId: "u1",
      ga4AccountId: "google-sub-a",
    });

    await expect(client.listDataStreams("properties/11")).resolves.toEqual([
      {
        name: "properties/11/dataStreams/22",
        type: "WEB_DATA_STREAM",
        displayName: "",
      },
    ]);
    await expect(
      client.getEnhancedMeasurementSettings("properties/11/dataStreams/22"),
    ).resolves.toMatchObject({
      streamEnabled: false,
      siteSearchEnabled: false,
    });
    await expect(client.listKeyEvents("properties/11")).resolves.toEqual([
      {
        eventName: "purchase",
        countingMethod: "COUNTING_METHOD_UNSPECIFIED",
        defaultValue: { numericValue: 0, currencyCode: "USD" },
      },
    ]);
    await expect(
      client.listCustomDimensions("properties/11"),
    ).resolves.toMatchObject([
      { displayName: "", scope: "EVENT", disallowAdsPersonalization: false },
    ]);
    await expect(client.listCustomMetrics("properties/11")).resolves.toEqual([
      {
        parameterName: "credits",
        displayName: "",
        description: "",
        measurementUnit: "MEASUREMENT_UNIT_UNSPECIFIED",
        scope: "METRIC_SCOPE_UNSPECIFIED",
        restrictedMetricType: [],
      },
    ]);
  });

  it("logs which field of a mismatched response failed, without its value", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.fetch.mockResolvedValueOnce(
      jsonResponse({
        keyEvents: [{ eventName: "purchase", custom: "secret" }],
      }),
    );

    await expect(
      createGa4AdminClient({
        userId: "u1",
        ga4AccountId: "google-sub-a",
      }).listKeyEvents("properties/11"),
    ).rejects.toBeInstanceOf(Ga4MalformedResponseError);

    expect(warn).toHaveBeenCalledWith(
      "ga4.admin-malformed-response",
      expect.objectContaining({
        resource: "keyEvents",
        issues: [expect.objectContaining({ path: "keyEvents.0.custom" })],
      }),
    );
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/secret|purchase/);
  });
});
