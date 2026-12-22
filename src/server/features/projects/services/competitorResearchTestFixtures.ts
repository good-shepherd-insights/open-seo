import type { LanguageModel } from "ai";
import { AppError } from "@/server/lib/errors";

export const market = { locationCode: 2840, languageCode: "en" };
export const business = {
  services: ["plumber", "pipe repair"],
  area: "Gaithersburg Maryland",
};
export const item = (domain: string | null, type = "organic") => ({
  type,
  domain,
  title: `${domain} title`,
  description: `${domain} description`,
});
export const serp = (data: unknown[], costUsd = 0.002) => ({
  data,
  billing: { costUsd },
});
export const model: LanguageModel = "test-model";
// Like the AI SDK, which drops errors thrown in onStepFinish.
export const stepFinished = async (onStepFinish: (step: object) => unknown) => {
  try {
    await onStepFinish({ providerMetadata: {} });
  } catch {}
};
export const outage = () => new AppError("UPSTREAM_UNAVAILABLE");
export const candidate = (domain: string) => ({ domain });
// A map-pack result: only a google.com/goto link, no site.
export const pin = (url: string) => ({
  ...item(null, "local_pack"),
  redirectUrl: `https://google.com/goto?url=${url}`,
});
// The link lookup's answer for { url: site }.
export const resolved = (sites: Record<string, string>, costUsd = 0.001) => ({
  data: new Map(
    Object.entries(sites).map(([url, site]) => [
      `https://google.com/goto?url=${url}`,
      site,
    ]),
  ),
  billing: { costUsd },
});
export const timeout = () =>
  Object.assign(new AppError("UPSTREAM_UNAVAILABLE"), {
    name: "DataForSEOTimeoutError",
  });
