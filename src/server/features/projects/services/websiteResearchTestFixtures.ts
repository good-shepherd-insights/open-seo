import { NoObjectGeneratedError } from "ai";

export const project = {
  id: "project",
  name: "Saved project",
  brandName: "Saved brand",
  domain: "saved.com",
  locationCode: 2840,
  languageCode: "en",
};
export const topics = [
  "rank tracker",
  "seo tool",
  "backlink checker",
  "keyword research",
  "site audit",
].map((name) => ({
  name,
  prompts: [1, 2, 3, 4, 5].map((n) => `${name} question ${n}?`),
}));
export const competitor = {
  name: "Researched rival",
  domain: "rival.com",
  notes: "Competing product",
};
export const competitorSearch = {
  services: ["rank tracker", "seo software", "keyword tracking tool"],
  area: "Gaithersburg Maryland",
};
export const overview = "Saved overview".padEnd(3800, ".");
export const savedKeys = [
  "business_overview",
  "positioning",
  "writing_preferences",
];
export const invalidJson = new NoObjectGeneratedError({
  response: { id: "", timestamp: new Date(), modelId: "" },
  usage: {
    inputTokens: 0,
    inputTokenDetails: {
      noCacheTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    outputTokens: 0,
    outputTokenDetails: { textTokens: 0, reasoningTokens: 0 },
    totalTokens: 0,
  },
  finishReason: "stop",
});
