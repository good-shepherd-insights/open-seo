import { normalizeAiSuggestion } from "@/shared/ai-prompt-suggestions";
import type { WebsiteResearch } from "@/types/schemas/projectWebsite";

/** Drops a topic that repeats an earlier topic's name or any prompt. */
export function dropRepeatedTopics(topics: WebsiteResearch["suggestedTopics"]) {
  const topicNames = new Set<string>();
  const promptTexts = new Set<string>();
  return topics.filter((topic) => {
    const name = normalizeAiSuggestion(topic.name);
    const prompts = topic.prompts.map(normalizeAiSuggestion);
    if (
      topicNames.has(name) ||
      new Set(prompts).size !== prompts.length ||
      prompts.some((prompt) => promptTexts.has(prompt))
    )
      return false;
    topicNames.add(name);
    for (const prompt of prompts) promptTexts.add(prompt);
    return true;
  });
}
